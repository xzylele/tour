import 'leaflet/dist/leaflet.css';

import type * as Leaflet from 'leaflet';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { Font } from '@/constants/theme';
import { clusterPins, type MapRegion, type TourMapProps } from '@/lib/map-cluster';
import { useAppTheme, useColors } from '@/theme/theme-provider';

// แผนที่บนเว็บ: Leaflet + แผ่นแผนที่ OpenStreetMap
// Leaflet ใช้ window ตอน import จึงโหลดใน useEffect (หลังหน้าเปิด) ไม่ให้พังตอน server render
// เปิดให้คนใช้จริงจำนวนมาก ควรเปลี่ยน TILE_URL เป็นผู้ให้บริการที่มีแพ็กเกจ (เช่น MapTiler) ดู HANDOFF

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const boundsOf = (r: MapRegion): Leaflet.LatLngBoundsExpression => [
  [r.lat - r.latDelta / 2, r.lng - r.lngDelta / 2],
  [r.lat + r.latDelta / 2, r.lng + r.lngDelta / 2],
];

const fitOptions = (p: TourMapProps): Leaflet.FitBoundsOptions => ({
  paddingTopLeft: [16, p.padding?.top ?? 16],
  paddingBottomRight: [16, p.padding?.bottom ?? 16],
});

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

export function TourMap(props: TourMapProps) {
  const C = useColors();
  const { scheme } = useAppTheme();
  const host = useRef<ComponentRef<typeof View>>(null);
  const lib = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const latest = useRef(props);
  const [ready, setReady] = useState(false);
  const [region, setRegion] = useState<MapRegion>(props.region);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const items = clusterPins(props.pins, region, size, props.selectedId);

  useEffect(() => {
    latest.current = props;
  });

  // สร้างแผนที่ครั้งเดียว
  useEffect(() => {
    let cancelled = false;
    let m: Leaflet.Map | null = null;
    import('leaflet').then((mod) => {
      const el = host.current as unknown as HTMLElement | null;
      if (cancelled || !el) return;
      const L = ((mod as { default?: typeof Leaflet }).default ?? mod) as typeof Leaflet;
      m = L.map(el, { worldCopyJump: true, zoomSnap: 0.5, minZoom: 2, zoomControl: false });
      // ปุ่มซูมไว้มุมขวาบน ใต้แถบปุ่มของหน้าที่ใช้
      const zoom = L.control.zoom({ position: 'topright', zoomInTitle: 'ซูมเข้า', zoomOutTitle: 'ซูมออก' }).addTo(m);
      zoom.getContainer()!.style.marginTop = '56px';
      L.tileLayer(TILE_URL, { maxZoom: 18, attribution: ATTRIBUTION }).addTo(m);
      m.fitBounds(boundsOf(latest.current.region), fitOptions(latest.current));
      const sync = () => {
        const b = m!.getBounds();
        const c = b.getCenter();
        setRegion({ lat: c.lat, lng: c.lng, latDelta: b.getNorth() - b.getSouth(), lngDelta: b.getEast() - b.getWest() });
      };
      m.on('moveend', sync);
      m.on('click', (e: Leaflet.LeafletMouseEvent) => {
        const p = latest.current;
        if (p.onMapPress) p.onMapPress({ lat: e.latlng.lat, lng: L.Util.wrapNum(e.latlng.lng, [-180, 180], true) });
        else p.onSelect?.(null);
      });
      lib.current = L;
      map.current = m;
      layer.current = L.layerGroup().addTo(m);
      sync();
      setReady(true);
    });
    return () => {
      cancelled = true;
      m?.remove();
      map.current = null;
      layer.current = null;
    };
  }, []);

  // เลื่อนไปพื้นที่ใหม่เมื่อหน้าที่ใช้ขอ
  useEffect(() => {
    if (ready) map.current?.flyToBounds(boundsOf(latest.current.region), { ...fitOptions(latest.current), duration: 0.5 });
  }, [props.regionKey, ready]);

  useEffect(() => {
    map.current?.invalidateSize();
  }, [size.width, size.height]);

  // โหมดมืด: กลับสีแผ่นแผนที่ (หมุดไม่โดน)
  useEffect(() => {
    const pane = map.current?.getPane('tilePane');
    if (pane) pane.style.filter = scheme === 'dark' ? 'invert(1) hue-rotate(180deg) brightness(0.9) contrast(0.9)' : '';
  }, [scheme, ready]);

  // วาดหมุดใหม่ (หมุดมีไม่กี่สิบตัว)
  useEffect(() => {
    const L = lib.current;
    const m = map.current;
    const g = layer.current;
    if (!ready || !L || !m || !g) return;
    g.clearLayers();
    for (const it of items) {
      if (it.kind === 'pin') {
        const { pin } = it;
        const on = pin.id === props.selectedId;
        const bg = on ? C.selectedBg : pin.hot ? C.marigold : C.surface;
        const fg = on ? C.selectedFg : pin.hot ? C.onMarigold : C.text;
        const border = on || pin.hot ? bg : C.track;
        const html =
          `<div style="position:absolute;left:0;top:0;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;cursor:pointer">` +
          `<div style="padding:5px 10px;border-radius:999px;background:${bg};border:1px solid ${border};color:${fg};font:13px/18px '${Font.semi}',sans-serif;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.18)">${pin.hot ? '🔥 ' : ''}${esc(pin.label)}</div>` +
          `<div style="width:8px;height:8px;margin-top:-5px;transform:rotate(45deg);background:${bg};border-right:1px solid ${border};border-bottom:1px solid ${border}"></div></div>`;
        L.marker([pin.lat, pin.lng], {
          icon: L.divIcon({ className: '', html, iconSize: [0, 0], iconAnchor: [0, 0] }),
          zIndexOffset: on ? 1000 : pin.hot ? 100 : 0,
          title: pin.label,
          alt: pin.label,
        })
          .on('click', () => latest.current.onSelect?.(pin.id))
          .addTo(g);
      } else {
        const html =
          `<div style="position:absolute;left:0;top:0;transform:translate(-50%,-50%);min-width:40px;height:40px;padding:0 8px;box-sizing:border-box;border-radius:20px;background:${C.selectedBg};border:3px solid ${C.surface};color:${C.selectedFg};display:flex;align-items:center;justify-content:center;font:14px '${Font.bold}',sans-serif;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.2)">${it.count}</div>`;
        const target = it.region;
        L.marker([it.lat, it.lng], {
          icon: L.divIcon({ className: '', html, iconSize: [0, 0], iconAnchor: [0, 0] }),
          zIndexOffset: 500,
          title: `${it.count} ทัวร์`,
        })
          .on('click', () => m.flyToBounds(boundsOf(target), { ...fitOptions(latest.current), duration: 0.5 }))
          .addTo(g);
      }
    }
  }, [items, ready, props.selectedId, C]);

  return (
    <View
      style={[styles.box, props.height ? { height: props.height } : styles.fill]}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      <View ref={host} style={StyleSheet.absoluteFill} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', overflow: 'hidden', zIndex: 0 },
  fill: { flex: 1 },
});
