import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';

import { Font } from '@/constants/theme';
import { clusterPins, type MapPin, type MapRegion, type TourMapProps } from '@/lib/map-cluster';
import { makeStyles, useAppTheme } from '@/theme/theme-provider';

// แผนที่บนมือถือ: Apple Maps (iOS) / Google Maps (Android) ผ่าน react-native-maps (ใช้ได้ใน Expo Go)
// เว็บใช้ tour-map.web.tsx (Leaflet + OpenStreetMap)

const toRN = (r: MapRegion): Region => ({
  latitude: r.lat,
  longitude: r.lng,
  latitudeDelta: r.latDelta,
  longitudeDelta: r.lngDelta,
});
const fromRN = (r: Region): MapRegion => ({
  lat: r.latitude,
  lng: r.longitude,
  latDelta: r.latitudeDelta,
  lngDelta: r.longitudeDelta,
});

export function TourMap(props: TourMapProps) {
  const { scheme } = useAppTheme();
  const ref = useRef<MapView>(null);
  const [region, setRegion] = useState<MapRegion>(props.region);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const items = clusterPins(props.pins, region, size, props.selectedId);

  useEffect(() => {
    ref.current?.animateToRegion(toRN(props.region), 450);
    // เลื่อนเฉพาะเมื่อหน้าที่ใช้ขอ (regionKey เปลี่ยน) ไม่ใช่ทุกครั้งที่ object ใหม่
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.regionKey]);

  return (
    <View
      style={[styles.box, props.height ? { height: props.height } : styles.fill]}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        initialRegion={toRN(props.region)}
        onRegionChangeComplete={(r) => setRegion(fromRN(r))}
        onPress={(e) => {
          // iOS ส่ง onPress ของแผนที่มาด้วยตอนแตะหมุด
          if (e.nativeEvent.action === 'marker-press') return;
          if (props.onMapPress)
            props.onMapPress({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude });
          else props.onSelect?.(null);
        }}
        userInterfaceStyle={scheme}
        mapPadding={{ top: props.padding?.top ?? 0, bottom: props.padding?.bottom ?? 0, left: 0, right: 0 }}
        showsPointsOfInterests={false}
        showsCompass={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}>
        {items.map((it) =>
          it.kind === 'pin' ? (
            <PinMarker
              key={`${it.pin.id}:${it.pin.id === props.selectedId ? 1 : 0}:${it.pin.label}`}
              pin={it.pin}
              selected={it.pin.id === props.selectedId}
              onPress={() => props.onSelect?.(it.pin.id)}
            />
          ) : (
            <ClusterMarker
              key={`c:${it.id}:${it.count}`}
              lat={it.lat}
              lng={it.lng}
              count={it.count}
              onPress={() => ref.current?.animateToRegion(toRN(it.region), 450)}
            />
          ),
        )}
      </MapView>
    </View>
  );
}

/**
 * Android วาด Marker ที่เป็น View เป็นรูปภาพ: ให้ติดตามการเปลี่ยนแปลงช่วงแรก (ฟอนต์/ขนาดโหลดเสร็จ) แล้วหยุด เพื่อไม่ให้แผนที่หน่วง
 * เปลี่ยนสถานะ (เลือก/ไม่เลือก) ใช้ key ใหม่ให้วาดใหม่
 */
function useTrackBriefly() {
  const [track, setTrack] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTrack(false), 600);
    return () => clearTimeout(t);
  }, []);
  return track;
}

function PinMarker(props: { pin: MapPin; selected: boolean; onPress: () => void }) {
  const styles = useStyles();
  const track = useTrackBriefly();
  const { pin, selected } = props;
  return (
    <Marker
      coordinate={{ latitude: pin.lat, longitude: pin.lng }}
      anchor={{ x: 0.5, y: 1 }}
      tracksViewChanges={track}
      zIndex={selected ? 10 : pin.hot ? 2 : 1}
      onPress={(e) => {
        e.stopPropagation?.();
        props.onPress();
      }}>
      <View style={styles.pinWrap}>
        <View style={[styles.pin, pin.hot && styles.pinHot, selected && styles.pinOn]}>
          <Text style={[styles.pinText, pin.hot && styles.pinTextHot, selected && styles.pinTextOn]}>
            {pin.hot ? '🔥 ' : ''}
            {pin.label}
          </Text>
        </View>
        <View style={[styles.tail, pin.hot && styles.tailHot, selected && styles.tailOn]} />
      </View>
    </Marker>
  );
}

function ClusterMarker(props: { lat: number; lng: number; count: number; onPress: () => void }) {
  const styles = useStyles();
  const track = useTrackBriefly();
  return (
    <Marker
      coordinate={{ latitude: props.lat, longitude: props.lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={track}
      onPress={(e) => {
        e.stopPropagation?.();
        props.onPress();
      }}>
      <View style={styles.cluster}>
        <Text style={styles.clusterText}>{props.count}</Text>
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', overflow: 'hidden' },
  fill: { flex: 1 },
});

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    pinWrap: { alignItems: 'center', padding: 2 },
    pin: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.track,
    },
    pinHot: { backgroundColor: C.marigold, borderColor: C.marigold },
    pinOn: { backgroundColor: C.selectedBg, borderColor: C.selectedBg },
    pinText: { fontFamily: Font.semi, fontSize: 13, color: C.text },
    pinTextHot: { color: C.onMarigold },
    pinTextOn: { color: C.selectedFg },
    tail: {
      width: 8,
      height: 8,
      marginTop: -5,
      transform: [{ rotate: '45deg' }],
      backgroundColor: C.surface,
      borderRightWidth: 1,
      borderBottomWidth: 1,
      borderColor: C.track,
    },
    tailHot: { backgroundColor: C.marigold, borderColor: C.marigold },
    tailOn: { backgroundColor: C.selectedBg, borderColor: C.selectedBg },
    cluster: {
      minWidth: 40,
      height: 40,
      paddingHorizontal: 8,
      borderRadius: 20,
      backgroundColor: C.selectedBg,
      borderWidth: 3,
      borderColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    clusterText: { fontFamily: Font.bold, fontSize: 14, color: C.selectedFg },
  }),
);
