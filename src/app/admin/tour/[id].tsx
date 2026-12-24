import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AddonsCard } from '@/components/addons-editor';
import { AdminScreen, Banner, Card, ChipGroup, FormField, SmallButton } from '@/components/admin-ui';
import { DateCalendar } from '@/components/date-calendar';
import { PrimaryButton } from '@/components/primary-button';
import { Scene } from '@/components/scene';
import { TourMap } from '@/components/tour-map';
import { Font } from '@/constants/theme';
import { PLACES, type LatLng } from '@/data/tour-coords';
import type { ItineraryDay, SceneColors, Tour } from '@/data/tours';
import {
  addDeparture,
  addTourGalleryImage,
  deleteDeparture,
  deleteTour,
  getTourById,
  makeGalleryImageCover,
  MAX_GALLERY,
  moveTourGalleryImage,
  removeTourGalleryImage,
  setTourLocation,
  removeTourImage,
  saveTour,
  setDeal,
  setDepartureSeats,
  uploadTourImage,
  type AdminDeparture,
  type AdminTour,
} from '@/lib/admin-api';
import { getDepartureInfo, setDepartureInfo } from '@/lib/ticket-info';
import { useBackOffice } from '@/hooks/use-back-office';
import { useNow } from '@/hooks/use-now';
import { formatCountdown } from '@/lib/deals';
import { formatBaht, formatThaiDate, todayIso } from '@/lib/format';
import { REGIONS } from '@/lib/map-cluster';
import { useTours } from '@/store/tours';
import { makeStyles } from '@/theme/theme-provider';

const CATEGORIES = ['ทะเล', 'ภูเขา', 'เมือง', 'ต่างประเทศ'] as const satisfies readonly Tour['category'][];

// สีภาพวิวสำเร็จรูป (ใช้แทนรูปถ่ายไปก่อน)
const SCENES: Record<string, SceneColors> = {
  ทะเล: { sky: '#9FD8E6', sun: '#FFD27A', far: '#2F7F6A', mid: '#3FA08A', near: '#138BA6' },
  ภูเขา: { sky: '#CFE4D2', sun: '#FFE08A', far: '#3B6E4E', mid: '#5E9A63', near: '#9CC77B' },
  เมือง: { sky: '#F6D9B8', sun: '#FF9F6B', far: '#8B5E3C', mid: '#B9825A', near: '#D9A86C' },
  ญี่ปุ่น: { sky: '#F7D6DE', sun: '#FF8A7A', far: '#5C6B8A', mid: '#8A9BB8', near: '#E8A0B4' },
  เกาหลี: { sky: '#DED6F2', sun: '#FFC27A', far: '#6F5F9A', mid: '#9A8CC4', near: '#C9B8E8' },
};
const SCENE_NAMES = Object.keys(SCENES);

type Form = {
  id: string;
  title: string;
  location: string;
  place: string;
  category: Tour['category'];
  scene: SceneColors;
  airportCode: string;
  airportCity: string;
  days: string;
  nights: string;
  price: string;
  childPrice: string;
  maxPerBooking: string;
  sortOrder: string;
  description: string;
  highlights: string;
  itinerary: ItineraryDay[];
  published: boolean;
};

const EMPTY: Form = {
  id: '',
  title: '',
  location: '',
  place: '',
  category: 'ทะเล',
  scene: SCENES['ทะเล'],
  airportCode: '',
  airportCity: '',
  days: '3',
  nights: '2',
  price: '',
  childPrice: '',
  maxPerBooking: '10',
  sortOrder: '100',
  description: '',
  highlights: '',
  itinerary: [{ day: 1, title: '', detail: '' }],
  published: false,
};

/** undefined = ยังไม่ได้รัน migration พิกัด, null = ไม่มีตำแหน่ง */
function toCoords(t: AdminTour): LatLng | null | undefined {
  if (t.lat === undefined) return undefined;
  return t.lat !== null && t.lng != null ? { lat: t.lat, lng: t.lng } : null;
}

function toForm(t: AdminTour): Form {
  return {
    id: t.id,
    title: t.title,
    location: t.location,
    place: t.place,
    category: t.category,
    scene: t.scene,
    airportCode: t.airport.code,
    airportCity: t.airport.city,
    days: String(t.days),
    nights: String(t.nights),
    price: String(t.price),
    childPrice: String(t.child_price),
    maxPerBooking: String(t.max_per_booking),
    sortOrder: String(t.sort_order),
    description: t.description,
    highlights: t.highlights.join('\n'),
    itinerary: t.itinerary.length ? t.itinerary : [{ day: 1, title: '', detail: '' }],
    published: t.is_published,
  };
}

const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

export default function AdminTourEditor() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const { refresh: refreshCustomerTours } = useTours();
  const scope = useBackOffice();

  const [form, setForm] = useState<Form>(EMPTY);
  const [departures, setDepartures] = useState<AdminDeparture[]>([]);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  // undefined = ฐานข้อมูลยังไม่มีคอลัมน์ gallery (ยังไม่ได้รัน migration 20261213030000)
  const [gallery, setGallery] = useState<string[] | undefined>(undefined);
  const [coords, setCoords] = useState<LatLng | null | undefined>(undefined);
  const [loadedId, setLoadedId] = useState<string | null>(isNew ? 'new' : null);
  const [notFound, setNotFound] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [banner, setBanner] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const reload = async (tourId: string) => {
    const res = await getTourById(tourId);
    if (res.error) return setBanner({ kind: 'error', text: res.error });
    if (!res.data) return setNotFound(true);
    setForm(toForm(res.data));
    setDepartures(res.data.tour_departures);
    setImageUrl(res.data.image_url ?? null);
    setGallery(res.data.gallery);
    setCoords(toCoords(res.data));
    setLoadedId(tourId);
  };

  useEffect(() => {
    if (isNew) return;
    let cancelled = false;
    getTourById(id).then((res) => {
      if (cancelled) return;
      if (res.error) setBanner({ kind: 'error', text: res.error });
      else if (!res.data) setNotFound(true);
      else {
        setForm(toForm(res.data));
        setDepartures(res.data.tour_departures);
        setImageUrl(res.data.image_url ?? null);
        setGallery(res.data.gallery);
        setCoords(toCoords(res.data));
        setLoadedId(id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [id, isNew]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const validate = (): Partial<Record<keyof Form, string>> => {
    const e: Partial<Record<keyof Form, string>> = {};
    if (isNew && !/^[a-z0-9-]{3,40}$/.test(form.id)) e.id = 'ใช้ a-z, 0-9 และ - ยาว 3-40 ตัว เช่น krabi-4-islands';
    if (form.title.trim().length < 3) e.title = 'กรุณากรอกชื่อทัวร์';
    if (!form.location.trim()) e.location = 'กรุณากรอกสถานที่';
    if (!form.place.trim()) e.place = 'กรุณากรอกชื่อสั้น';
    if (!/^[A-Z]{3}$/.test(form.airportCode.trim().toUpperCase())) e.airportCode = 'รหัส 3 ตัวอักษร เช่น HKT';
    if (!form.airportCity.trim()) e.airportCity = 'กรุณากรอกเมือง';
    if (!(int(form.days) >= 1)) e.days = 'อย่างน้อย 1';
    if (!(int(form.nights) >= 0)) e.nights = 'ตัวเลข';
    if (!(int(form.price) >= 0)) e.price = 'ตัวเลข (บาท)';
    if (!(int(form.childPrice) >= 0)) e.childPrice = 'ตัวเลข (บาท)';
    if (!(int(form.maxPerBooking) >= 1)) e.maxPerBooking = 'อย่างน้อย 1';
    if (!(int(form.sortOrder) >= 0)) e.sortOrder = 'ตัวเลข';
    if (form.description.trim().length < 10) e.description = 'กรุณาเขียนรายละเอียดสั้น ๆ';
    return e;
  };

  const onSave = async () => {
    setBanner(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) {
      setBanner({ kind: 'error', text: 'กรุณาแก้ช่องที่มีข้อความสีแดง' });
      return;
    }
    setSaving(true);
    const res = await saveTour(
      {
        id: isNew ? form.id : id,
        title: form.title.trim(),
        location: form.location.trim(),
        place: form.place.trim(),
        category: form.category,
        scene: form.scene,
        airport: { code: form.airportCode.trim().toUpperCase(), city: form.airportCity.trim() },
        days: int(form.days),
        nights: int(form.nights),
        price: int(form.price),
        child_price: int(form.childPrice),
        max_per_booking: int(form.maxPerBooking),
        sort_order: int(form.sortOrder),
        description: form.description.trim(),
        highlights: form.highlights
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        itinerary: form.itinerary
          .filter((d) => d.title.trim())
          .map((d, i) => ({ day: i + 1, title: d.title.trim(), detail: d.detail.trim() })),
        is_published: form.published,
      },
      isNew,
      scope.agencyId,
    );
    setSaving(false);
    if (res.error) return setBanner({ kind: 'error', text: res.error });
    refreshCustomerTours();
    if (isNew) {
      // ไปหน้าแก้ไขของทัวร์ใหม่ เพื่อเพิ่มรอบเดินทางต่อ
      router.replace({ pathname: '/admin/tour/[id]', params: { id: form.id } });
      return;
    }
    setBanner({ kind: 'ok', text: 'บันทึกแล้ว' });
  };

  const onDelete = async () => {
    const res = await deleteTour(id);
    if (res.error) return setBanner({ kind: 'error', text: res.error });
    refreshCustomerTours();
    router.back();
  };

  if (notFound) {
    return (
      <AdminScreen title="ไม่พบทัวร์">
        <Banner kind="error">ไม่พบทัวร์รหัส {id}</Banner>
      </AdminScreen>
    );
  }

  const loading = !isNew && loadedId !== id;

  return (
    <AdminScreen
      title={isNew ? 'เพิ่มทัวร์ใหม่' : 'แก้ไขทัวร์'}
      subtitle={isNew ? 'กรอกข้อมูล แล้วเพิ่มรอบเดินทางหลังบันทึก' : id}
      footer={
        <PrimaryButton
          title={saving ? 'กำลังบันทึก…' : 'บันทึกทัวร์'}
          arrow
          height={52}
          disabled={saving || loading}
          onPress={onSave}
        />
      }>
      {banner && <Banner kind={banner.kind}>{banner.text}</Banner>}
      {loading && <Text style={styles.muted}>กำลังโหลด…</Text>}

      <Card title="การแสดงผล">
        <ChipGroup
          options={['published', 'hidden'] as const}
          value={form.published ? 'published' : 'hidden'}
          onChange={(v) => set('published', v === 'published')}
          label={(v) => (v === 'published' ? 'เผยแพร่ (ลูกค้าเห็น)' : 'ซ่อน')}
        />
        <Text style={styles.muted}>ทัวร์ที่ซ่อนจะไม่แสดงในแอป แต่การจองเดิมยังอยู่ครบ</Text>
      </Card>

      <Card title="ข้อมูลหลัก">
        {isNew && (
          <FormField
            label="รหัสทัวร์ (แก้ภายหลังไม่ได้)"
            value={form.id}
            onChangeText={(v) => set('id', v.toLowerCase())}
            placeholder="krabi-4-islands"
            autoCapitalize="none"
            error={errors.id}
          />
        )}
        <FormField label="ชื่อทัวร์" value={form.title} onChangeText={(v) => set('title', v)} error={errors.title} />
        <View style={styles.row}>
          <FormField
            label="สถานที่"
            value={form.location}
            onChangeText={(v) => set('location', v)}
            placeholder="ภูเก็ต · กระบี่"
            error={errors.location}
          />
          <FormField
            label="ชื่อสั้นบนการ์ด"
            value={form.place}
            onChangeText={(v) => set('place', v)}
            placeholder="ภูเก็ต"
            error={errors.place}
          />
        </View>
        <Text style={styles.label}>หมวด</Text>
        <ChipGroup options={CATEGORIES} value={form.category} onChange={(v) => set('category', v)} />
        <View style={styles.row}>
          <FormField
            label="รหัสสนามบินปลายทาง"
            value={form.airportCode}
            onChangeText={(v) => set('airportCode', v.toUpperCase())}
            placeholder="HKT"
            autoCapitalize="characters"
            maxLength={3}
            error={errors.airportCode}
          />
          <FormField
            label="เมืองปลายทาง"
            value={form.airportCity}
            onChangeText={(v) => set('airportCity', v)}
            placeholder="ภูเก็ต"
            error={errors.airportCity}
          />
        </View>
      </Card>

      <Card title="ราคาและระยะเวลา">
        <View style={styles.row}>
          <FormField label="ราคาผู้ใหญ่ (บาท)" value={form.price} onChangeText={(v) => set('price', v)} keyboardType="number-pad" error={errors.price} />
          <FormField label="ราคาเด็ก (บาท)" value={form.childPrice} onChangeText={(v) => set('childPrice', v)} keyboardType="number-pad" error={errors.childPrice} />
        </View>
        <View style={styles.row}>
          <FormField label="วัน" value={form.days} onChangeText={(v) => set('days', v)} keyboardType="number-pad" error={errors.days} />
          <FormField label="คืน" value={form.nights} onChangeText={(v) => set('nights', v)} keyboardType="number-pad" error={errors.nights} />
          <FormField label="จองได้สูงสุด / ครั้ง" value={form.maxPerBooking} onChangeText={(v) => set('maxPerBooking', v)} keyboardType="number-pad" error={errors.maxPerBooking} />
          <FormField label="ลำดับการแสดง" value={form.sortOrder} onChangeText={(v) => set('sortOrder', v)} keyboardType="number-pad" hint="น้อย = แสดงก่อน" error={errors.sortOrder} />
        </View>
        <Text style={styles.muted}>เปลี่ยนราคาแล้วมีผลกับการจองใหม่เท่านั้น การจองเดิมใช้ราคาตอนที่จอง</Text>
      </Card>

      <Card title="รายละเอียด">
        <FormField label="คำอธิบาย" value={form.description} onChangeText={(v) => set('description', v)} multiline error={errors.description} />
        <FormField label="ไฮไลต์ (บรรทัดละ 1 ข้อ)" value={form.highlights} onChangeText={(v) => set('highlights', v)} multiline />
      </Card>

      <Card
        title="แผนการเดินทาง"
        right={
          <SmallButton
            title="+ เพิ่มวัน"
            onPress={() => set('itinerary', [...form.itinerary, { day: form.itinerary.length + 1, title: '', detail: '' }])}
          />
        }>
        {form.itinerary.map((d, i) => (
          <View key={i} style={styles.dayRow}>
            <Text style={styles.dayNum}>วัน {i + 1}</Text>
            <View style={styles.dayFields}>
              <FormField
                label="หัวข้อ"
                value={d.title}
                onChangeText={(v) => set('itinerary', form.itinerary.map((x, j) => (j === i ? { ...x, title: v } : x)))}
              />
              <FormField
                label="รายละเอียด"
                value={d.detail}
                onChangeText={(v) => set('itinerary', form.itinerary.map((x, j) => (j === i ? { ...x, detail: v } : x)))}
              />
            </View>
            {form.itinerary.length > 1 && (
              <SmallButton
                title="ลบ"
                variant="danger"
                onPress={() => set('itinerary', form.itinerary.filter((_, j) => j !== i))}
              />
            )}
          </View>
        ))}
      </Card>

      <Card title="รูปทัวร์">
        {isNew ? (
          <Text style={styles.muted}>บันทึกทัวร์ก่อน แล้วจึงอัปโหลดรูปได้</Text>
        ) : (
          loadedId === id && (
            <TourImageEditor
              tourId={id}
              url={imageUrl}
              onChanged={(url) => {
                setImageUrl(url);
                refreshCustomerTours();
              }}
            />
          )
        )}
      </Card>

      {!isNew && loadedId === id && (
        <Card title={`รูปเพิ่มเติม${gallery ? ` (${gallery.length}/${MAX_GALLERY})` : ''}`}>
          {gallery === undefined ? (
            <Text style={styles.muted}>ต้องรัน migration 20261213030000 ก่อน จึงจะเพิ่มรูปได้หลายรูป</Text>
          ) : (
            <GalleryEditor
              tourId={id}
              gallery={gallery}
              cover={imageUrl}
              onChanged={(next, cover) => {
                setGallery(next);
                if (cover !== undefined) setImageUrl(cover);
                refreshCustomerTours();
              }}
            />
          )}
        </Card>
      )}

      {!isNew && loadedId === id && (
        <Card title="ตำแหน่งบนแผนที่">
          {coords === undefined ? (
            <Text style={styles.muted}>ต้องรัน migration 20261215000000 ก่อน จึงจะตั้งตำแหน่งทัวร์ได้</Text>
          ) : (
            <LocationEditor
              key={coords ? `${coords.lat},${coords.lng}` : 'none'}
              tourId={id}
              value={coords}
              onChanged={(next) => {
                setCoords(next);
                refreshCustomerTours();
              }}
            />
          )}
        </Card>
      )}

      <Card title="ภาพวิวสำเร็จรูป (ใช้เมื่อไม่มีรูป)">
        <Scene scene={form.scene} style={styles.scene} />
        <ChipGroup
          options={SCENE_NAMES}
          value={SCENE_NAMES.find((n) => SCENES[n].sky === form.scene.sky) ?? ''}
          onChange={(v) => set('scene', SCENES[v])}
        />
      </Card>

      {!isNew && loadedId === id && (
        <DeparturesCard
          tourId={id}
          price={int(form.price) || 0}
          departures={departures}
          onChanged={async () => {
            await reload(id);
            refreshCustomerTours();
          }}
        />
      )}

      {!isNew && loadedId === id && <AddonsCard tourId={id} />}

      {!isNew && (
        <Card title="ลบทัวร์">
          <Text style={styles.muted}>ลบได้เฉพาะทัวร์ที่ยังไม่เคยมีการจอง ถ้ามีการจองแล้วให้ซ่อนแทน</Text>
          <View style={styles.rowStart}>
            <SmallButton title="ลบทัวร์นี้" variant="danger" confirm="แตะอีกครั้งเพื่อลบ" onPress={onDelete} />
          </View>
        </Card>
      )}
    </AdminScreen>
  );
}

function TourImageEditor(props: { tourId: string; url: string | null; onChanged: (url: string | null) => void }) {
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uploaded = props.url?.includes('/storage/v1/object/public/tour-images/') ? props.url : null;

  const pick = async () => {
    setError(null);
    // เลือกจากคลังรูปของระบบ ไม่ต้องขอสิทธิ์ล่วงหน้า (ระบบถามเองถ้าจำเป็น)
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.8,
      base64: true,
    });
    if (result.canceled || !result.assets[0]) return;
    setBusy(true);
    const res = await uploadTourImage(props.tourId, result.assets[0], props.url);
    setBusy(false);
    if (res.data === null) return setError(res.error);
    props.onChanged(res.data);
  };

  const remove = async () => {
    setError(null);
    setBusy(true);
    const res = await removeTourImage(props.tourId, props.url);
    setBusy(false);
    if (res.data === null) return setError(res.error);
    props.onChanged(null);
  };

  return (
    <View style={styles.imageBox}>
      {error && <Banner kind="error">{error}</Banner>}
      {uploaded ? (
        <Image source={{ uri: uploaded }} style={styles.photo} contentFit="cover" transition={150} />
      ) : (
        <Text style={styles.muted}>
          ยังไม่มีรูปที่อัปโหลด ลูกค้าจะเห็นรูปตั้งต้นของทัวร์หรือภาพวิวสำเร็จรูปด้านล่าง
        </Text>
      )}
      <Text style={styles.muted}>JPG, PNG หรือ WebP ไม่เกิน 5 MB · แนะนำรูปแนวตั้ง 4:5 · อัปโหลดแล้วลูกค้าเห็นทันที</Text>
      <View style={styles.rowGap}>
        <SmallButton
          title={busy ? 'กำลังอัปโหลด…' : uploaded ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}
          variant="marigold"
          disabled={busy}
          onPress={pick}
        />
        {uploaded && (
          <SmallButton title="เอารูปออก" variant="danger" confirm="แตะอีกครั้งเพื่อเอาออก" disabled={busy} onPress={remove} />
        )}
      </View>
    </View>
  );
}

/** รูปเพิ่มเติมของทัวร์ (ลูกค้าปัดดูต่อจากรูปหลัก) เพิ่มทีละหลายรูป เลื่อนลำดับ ตั้งเป็นรูปหลัก หรือลบ */
function LocationEditor(props: { tourId: string; value: LatLng | null; onChanged: (c: LatLng | null) => void }) {
  const styles = useStyles();
  const [draft, setDraft] = useState<LatLng | null>(props.value);
  const [view, setView] = useState({ n: 0, at: props.value });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = draft?.lat !== props.value?.lat || draft?.lng !== props.value?.lng;

  const save = async (next: LatLng | null) => {
    setBusy(true);
    setError(null);
    const res = await setTourLocation(props.tourId, next);
    setBusy(false);
    if (res.error) return setError(res.error);
    props.onChanged(next);
  };

  return (
    <View style={styles.locBox}>
      <Text style={styles.muted}>
        เลือกจุดหมายด้านล่าง หรือแตะบนแผนที่เพื่อปักหมุดเอง ลูกค้าจะเห็นทัวร์นี้ในหน้าค้นหาแบบแผนที่
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.placeRow}>
        {PLACES.map((p) => (
          <SmallButton
            key={p.name}
            title={p.name}
            onPress={() => {
              const at = { lat: p.lat, lng: p.lng };
              setDraft(at);
              setView((v) => ({ n: v.n + 1, at }));
            }}
          />
        ))}
      </ScrollView>
      <View style={styles.mapFrame}>
        <TourMap
          height={260}
          pins={draft ? [{ id: 'here', lat: draft.lat, lng: draft.lng, label: '📍 ทัวร์นี้' }] : []}
          selectedId="here"
          onMapPress={setDraft}
          region={view.at ? { ...view.at, latDelta: 3, lngDelta: 3 } : REGIONS.thailand}
          regionKey={view.n}
        />
      </View>
      <Text style={styles.muted}>
        {draft ? `ละติจูด ${draft.lat.toFixed(4)}, ลองจิจูด ${draft.lng.toFixed(4)}` : 'ยังไม่ได้ตั้งตำแหน่ง ทัวร์นี้จะไม่แสดงบนแผนที่'}
      </Text>
      {error && <Banner kind="error">{error}</Banner>}
      <View style={styles.locActions}>
        <SmallButton
          title={busy ? 'กำลังบันทึก…' : 'บันทึกตำแหน่ง'}
          variant="marigold"
          disabled={busy || !draft || !changed}
          onPress={() => save(draft)}
        />
        {props.value ? (
          <SmallButton
            title="เอาออกจากแผนที่"
            variant="danger"
            confirm="ยืนยันเอาออก"
            disabled={busy}
            onPress={() => save(null)}
          />
        ) : null}
      </View>
    </View>
  );
}

function GalleryEditor(props: {
  tourId: string;
  gallery: string[];
  cover: string | null;
  onChanged: (gallery: string[], cover?: string | null) => void;
}) {
  const styles = useStyles();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const left = MAX_GALLERY - props.gallery.length;

  const add = async () => {
    setError(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: left,
      quality: 0.8,
      base64: true,
    });
    if (result.canceled || result.assets.length === 0) return;
    let current = props.gallery;
    const assets = result.assets.slice(0, left);
    for (const [i, asset] of assets.entries()) {
      setBusy(`กำลังอัปโหลด ${i + 1}/${assets.length}…`);
      const res = await addTourGalleryImage(props.tourId, asset, current);
      if (res.data === null) {
        setError(res.error);
        break;
      }
      current = res.data;
      props.onChanged(current);
    }
    setBusy(null);
  };

  const run = async (label: string, fn: () => Promise<{ error: string | null }>) => {
    setError(null);
    setBusy(label);
    const res = await fn();
    setBusy(null);
    if (res.error) setError(res.error);
  };

  return (
    <View style={styles.imageBox}>
      {error && <Banner kind="error">{error}</Banner>}
      <Text style={styles.muted}>
        ลูกค้าปัดดูต่อจากรูปหลักในหน้าทัวร์ · เลือกได้หลายรูปพร้อมกัน · ไม่เกิน 5 MB ต่อรูป
      </Text>
      {props.gallery.map((url, i) => (
        <View key={url} style={styles.galleryRow}>
          <Image source={{ uri: url }} style={styles.thumb} contentFit="cover" transition={150} />
          <View style={styles.galleryActions}>
            <Text style={styles.muted}>รูปที่ {i + 2}</Text>
            <View style={styles.rowGap}>
              <SmallButton
                title="↑"
                disabled={!!busy || i === 0}
                onPress={() =>
                  run('กำลังบันทึก…', async () => {
                    const res = await moveTourGalleryImage(props.tourId, url, -1, props.gallery);
                    if (res.data) props.onChanged(res.data);
                    return res;
                  })
                }
              />
              <SmallButton
                title="↓"
                disabled={!!busy || i === props.gallery.length - 1}
                onPress={() =>
                  run('กำลังบันทึก…', async () => {
                    const res = await moveTourGalleryImage(props.tourId, url, 1, props.gallery);
                    if (res.data) props.onChanged(res.data);
                    return res;
                  })
                }
              />
              <SmallButton
                title="ตั้งเป็นรูปหลัก"
                disabled={!!busy}
                onPress={() =>
                  run('กำลังบันทึก…', async () => {
                    const res = await makeGalleryImageCover(props.tourId, url, props.gallery, props.cover);
                    if (res.data) props.onChanged(res.data.gallery, res.data.cover);
                    return res;
                  })
                }
              />
              <SmallButton
                title="ลบ"
                variant="danger"
                confirm="ยืนยันลบ"
                disabled={!!busy}
                onPress={() =>
                  run('กำลังลบ…', async () => {
                    const res = await removeTourGalleryImage(props.tourId, url, props.gallery);
                    if (res.data) props.onChanged(res.data);
                    return res;
                  })
                }
              />
            </View>
          </View>
        </View>
      ))}
      <View style={styles.rowGap}>
        <SmallButton
          title={busy ?? (left > 0 ? `+ เพิ่มรูป (อีก ${left} รูป)` : 'ครบ 8 รูปแล้ว')}
          variant="marigold"
          disabled={!!busy || left <= 0}
          onPress={add}
        />
      </View>
    </View>
  );
}

const DEAL_PCTS = ['0', '10', '15', '20', '30', '40', '50'] as const;
const DEAL_ENDS = ['close', '24h', '3d', '7d'] as const;
const DEAL_END_LABEL: Record<(typeof DEAL_ENDS)[number], string> = {
  close: 'จนปิดรับจอง',
  '24h': '24 ชม.',
  '3d': '3 วัน',
  '7d': '7 วัน',
};
const DEAL_END_MS = { close: 0, '24h': 864e5, '3d': 3 * 864e5, '7d': 7 * 864e5 };

/** ดีลที่ยังใช้ได้ของรอบนี้ (null = ไม่มี/หมดแล้ว) */
function activeDeal(d: AdminDeparture, now: number) {
  if (!d.deal_pct) return null;
  const end = d.deal_until ? Date.parse(d.deal_until) : Date.parse(`${d.departure}T00:00:00Z`);
  return end > now ? { pct: d.deal_pct, end } : null;
}

function DealEditor(props: { tourId: string; departure: AdminDeparture; price: number; onDone: (saved: boolean) => void }) {
  const styles = useStyles();
  const current = props.departure.deal_pct ?? 0;
  const [pct, setPct] = useState<(typeof DEAL_PCTS)[number]>(
    // ยังไม่มีดีล: เริ่มที่ -20% ให้กดเปิดได้เลย
    current > 0 && (DEAL_PCTS as readonly string[]).includes(String(current)) ? (String(current) as (typeof DEAL_PCTS)[number]) : '20',
  );
  const [end, setEnd] = useState<(typeof DEAL_ENDS)[number]>('close');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (value: number) => {
    setBusy(true);
    setError(null);
    const until = value > 0 && end !== 'close' ? new Date(Date.now() + DEAL_END_MS[end]).toISOString() : null;
    const res = await setDeal(props.tourId, props.departure.departure, value, until);
    setBusy(false);
    if (res.error) return setError(res.error);
    props.onDone(true);
  };

  const n = Number(pct);
  return (
    <View style={styles.dealBox}>
      {error && <Banner kind="error">{error}</Banner>}
      <Text style={styles.label}>ส่วนลด</Text>
      <ChipGroup options={DEAL_PCTS} value={pct} onChange={setPct} label={(v) => (v === '0' ? 'ไม่มีดีล' : `-${v}%`)} />
      {n > 0 && (
        <>
          <Text style={styles.label}>ดีลหมดเมื่อ</Text>
          <ChipGroup options={DEAL_ENDS} value={end} onChange={setEnd} label={(v) => DEAL_END_LABEL[v]} />
          <Text style={styles.muted}>
            ราคาผู้ใหญ่ {formatBaht(props.price)} → {formatBaht(Math.round((props.price * (100 - n)) / 100))} ต่อท่าน ·
            ส่วนลดหักจากยอดของเอเจนซี คอมมิชชันคิดจากยอดหลังลด
          </Text>
        </>
      )}
      <View style={styles.rowStart}>
        <SmallButton title={n > 0 ? 'เปิดดีล' : 'ปิดดีล'} variant="marigold" disabled={busy} onPress={() => save(n)} />
        <SmallButton title="ยกเลิก" disabled={busy} onPress={() => props.onDone(false)} />
      </View>
    </View>
  );
}

// เวลานัดพบ จุดนัดพบ และไกด์ของรอบ: แสดงในตั๋วของลูกค้า (ไกด์เห็นเฉพาะลูกค้าที่ชำระแล้ว)
function MeetEditor(props: { tourId: string; departure: string; onDone: () => void }) {
  const styles = useStyles();
  const [loaded, setLoaded] = useState(false);
  const [time, setTime] = useState('');
  const [point, setPoint] = useState('');
  const [guide, setGuide] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getDepartureInfo(props.tourId, props.departure).then((i) => {
      if (cancelled) return;
      setTime(i.meetTime ?? '');
      setPoint(i.meetPoint ?? '');
      setGuide(i.guideName ?? '');
      setPhone(i.guidePhone ?? '');
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [props.tourId, props.departure]);

  const save = async () => {
    setError(null);
    setSaved(false);
    if (time.trim() && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(time.trim())) return setError('เวลานัดพบต้องเป็นรูปแบบ 07:30');
    if (phone.trim() && !guide.trim()) return setError('ใส่ชื่อไกด์ด้วย');
    setBusy(true);
    const res = await setDepartureInfo(props.tourId, props.departure, {
      meetTime: time.trim() || null,
      meetPoint: point.trim() || null,
      guideName: guide.trim() || null,
      guidePhone: phone.replace(/\s/g, '') || null,
    });
    setBusy(false);
    if (res.error) return setError(res.error);
    setSaved(true);
  };

  if (!loaded) return <Text style={styles.muted}>กำลังโหลด…</Text>;
  return (
    <View style={styles.dealBox}>
      {error && <Banner kind="error">{error}</Banner>}
      {saved && <Banner kind="ok">บันทึกแล้ว ลูกค้าเห็นในตั๋วทันที</Banner>}
      <FormField label="เวลานัดพบ" value={time} onChangeText={setTime} placeholder="07:30" maxLength={5} />
      <FormField
        label="จุดนัดพบ"
        value={point}
        onChangeText={setPoint}
        placeholder="เช่น ประตูท่าแพ หน้าร้านกาแฟ"
        maxLength={200}
      />
      <FormField label="ชื่อไกด์" value={guide} onChangeText={setGuide} placeholder="ไม่บังคับ" maxLength={80} />
      <FormField
        label="เบอร์ไกด์"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="ไม่บังคับ"
        hint="ลูกค้าเห็นชื่อและเบอร์ไกด์เฉพาะหลังชำระเงินแล้ว"
        maxLength={20}
      />
      <View style={styles.rowStart}>
        <SmallButton title={busy ? 'กำลังบันทึก…' : 'บันทึก'} variant="marigold" disabled={busy} onPress={save} />
        <SmallButton title="ปิด" disabled={busy} onPress={props.onDone} />
      </View>
    </View>
  );
}

function DeparturesCard(props: {
  tourId: string;
  price: number;
  departures: AdminDeparture[];
  onChanged: () => Promise<void>;
}) {
  const [dealFor, setDealFor] = useState<string | null>(null);
  const [meetFor, setMeetFor] = useState<string | null>(null);
  const now = useNow(30_000);
  const styles = useStyles();
  const [dates, setDates] = useState<string[]>([]);
  const [seats, setSeats] = useState('20');
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const today = todayIso();
  // จองได้ถึงก่อนวันเดินทาง จึงเพิ่มรอบได้ตั้งแต่พรุ่งนี้
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);

  const run = async (fn: () => Promise<{ error: string | null }>) => {
    setError(null);
    setBusy(true);
    const res = await fn();
    if (res.error) setError(res.error);
    else await props.onChanged();
    setBusy(false);
    return !res.error;
  };

  const onAdd = async () => {
    if (dates.length === 0) return setError('แตะเลือกวันเดินทางในปฏิทินก่อน');
    if (!(int(seats) >= 1)) return setError('จำนวนที่นั่งต้องเป็นตัวเลขอย่างน้อย 1');
    const ok = await run(async () => {
      for (const d of [...dates].sort()) {
        const res = await addDeparture(props.tourId, d, int(seats));
        if (res.error) return { error: `${formatThaiDate(d)}: ${res.error}` };
        setDates((list) => list.filter((x) => x !== d));
      }
      return { error: null };
    });
    if (ok) setDates([]);
  };

  return (
    <Card title={`รอบเดินทาง (${props.departures.length})`}>
      {error && <Banner kind="error">{error}</Banner>}
      {props.departures.length === 0 && <Text style={styles.muted}>ยังไม่มีรอบเดินทาง ลูกค้าจะยังจองไม่ได้</Text>}
      {props.departures.map((d) => {
        const past = d.departure <= today;
        const value = edits[d.departure] ?? String(d.seats_total);
        const changed = value !== String(d.seats_total);
        const deal = activeDeal(d, now);
        return (
          <View key={d.departure} style={[styles.depRow, past && styles.past]}>
            <View style={styles.depInfo}>
              <Text style={styles.depDate}>{formatThaiDate(d.departure)}</Text>
              <Text style={styles.muted}>
                จองแล้ว {d.seats_booked} · เหลือ {d.seats_total - d.seats_booked}
                {past ? ' · ผ่านไปแล้ว' : ''}
              </Text>
              {deal && (
                <Text style={styles.deal}>
                  ดีลไฟไหม้ -{deal.pct}% · เหลือเวลา {formatCountdown(deal.end - now)}
                </Text>
              )}
            </View>
            <View style={styles.seatsBox}>
              <FormField
                label="ที่นั่งทั้งหมด"
                value={value}
                onChangeText={(v) => setEdits((e) => ({ ...e, [d.departure]: v }))}
                keyboardType="number-pad"
              />
            </View>
            {changed && (
              <SmallButton
                title="บันทึก"
                variant="marigold"
                disabled={busy}
                onPress={async () => {
                  const n = int(value);
                  if (!(n >= d.seats_booked)) return setError(`ต้องไม่น้อยกว่าที่จองไปแล้ว (${d.seats_booked})`);
                  if (await run(() => setDepartureSeats(props.tourId, d.departure, n)))
                    setEdits((e) => {
                      const next = { ...e };
                      delete next[d.departure];
                      return next;
                    });
                }}
              />
            )}
            {!past && d.deal_pct !== undefined && (
              <SmallButton
                title={deal ? 'แก้ดีล' : 'ตั้งดีล'}
                disabled={busy}
                onPress={() => setDealFor(dealFor === d.departure ? null : d.departure)}
              />
            )}
            {dealFor === d.departure && (
              <DealEditor
                tourId={props.tourId}
                departure={d}
                price={props.price}
                onDone={async (saved) => {
                  setDealFor(null);
                  if (saved) await props.onChanged();
                }}
              />
            )}
            {!past && (
              <SmallButton
                title="นัดพบ/ไกด์"
                disabled={busy}
                onPress={() => setMeetFor(meetFor === d.departure ? null : d.departure)}
              />
            )}
            {meetFor === d.departure && (
              <MeetEditor tourId={props.tourId} departure={d.departure} onDone={() => setMeetFor(null)} />
            )}
            {d.seats_booked === 0 && (
              <SmallButton
                title="ลบ"
                variant="danger"
                confirm="ยืนยันลบ"
                disabled={busy}
                onPress={() => run(() => deleteDeparture(props.tourId, d.departure))}
              />
            )}
          </View>
        );
      })}

      <Text style={styles.label}>เพิ่มรอบเดินทาง (แตะได้หลายวัน)</Text>
      <DateCalendar
        minDate={tomorrow}
        selected={dates}
        taken={props.departures.map((d) => d.departure)}
        onToggle={(d) => setDates((list) => (list.includes(d) ? list.filter((x) => x !== d) : [...list, d]))}
      />
      {dates.length > 0 && (
        <Text style={styles.muted}>
          เลือกแล้ว: {[...dates].sort().map((d) => formatThaiDate(d)).join(', ')}
        </Text>
      )}
      <View style={styles.addRow}>
        <FormField label="ที่นั่งต่อรอบ" value={seats} onChangeText={setSeats} keyboardType="number-pad" />
        <View style={styles.addBtn}>
          <SmallButton
            title={dates.length > 1 ? `+ เพิ่ม ${dates.length} รอบ` : '+ เพิ่มรอบ'}
            variant="marigold"
            disabled={busy || dates.length === 0}
            onPress={onAdd}
          />
        </View>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    label: { fontFamily: Font.semi, fontSize: 13, color: C.muted },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    rowStart: { flexDirection: 'row' },
    rowGap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    imageBox: { gap: 10 },
    photo: { width: '100%', maxWidth: 320, aspectRatio: 4 / 5, borderRadius: 18 },
    galleryRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    locBox: { gap: 10 },
    locActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    placeRow: { gap: 6, paddingRight: 8 },
    mapFrame: { borderRadius: 16, overflow: 'hidden' },
    thumb: { width: 84, aspectRatio: 4 / 5, borderRadius: 12 },
    galleryActions: { flex: 1, gap: 6 },
    scene: { height: 120, borderRadius: 18 },
    dayRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 10,
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.track,
    },
    dayNum: { fontFamily: Font.display, fontSize: 14, color: C.text, width: 44, paddingBottom: 14 },
    dayFields: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 10, minWidth: 0 },
    depRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'flex-end',
      gap: 10,
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.track,
    },
    past: { opacity: 0.55 },
    depInfo: { flexGrow: 1, flexBasis: 180, paddingBottom: 6 },
    depDate: { fontFamily: Font.semi, fontSize: 15, color: C.text },
    seatsBox: { width: 120 },
    addRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10, marginTop: 4 },
    addBtn: { paddingBottom: 4 },
    deal: { fontFamily: Font.semi, fontSize: 13, lineHeight: 20, color: C.warningFg },
    dealBox: { flexBasis: '100%', gap: 8, padding: 12, borderRadius: 16, backgroundColor: C.surfaceMuted },
  }),
);
