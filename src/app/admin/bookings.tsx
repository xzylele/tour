import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card, ChipGroup, SmallButton, StatusPill } from '@/components/admin-ui';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import {
  listBookings,
  listTours,
  setBookingStatus,
  type AdminBooking,
  type AdminTour,
} from '@/lib/admin-api';
import { formatBaht, formatShortThaiDate, formatThaiDate } from '@/lib/format';
import { addonLine, listBookingAddons, type BookingAddon } from '@/lib/addons';
import { exportManifest, listTravellers, type ManifestRow, type Traveller } from '@/lib/travellers';
import { useTours } from '@/store/tours';
import { makeStyles } from '@/theme/theme-provider';

const FILTERS = ['all', 'pending', 'paid', 'cancelled'] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, string> = {
  all: 'ทั้งหมด',
  pending: 'รอชำระ',
  paid: 'ชำระแล้ว',
  cancelled: 'ยกเลิก',
};

export default function AdminBookings() {
  const styles = useStyles();
  const params = useLocalSearchParams<{ tour?: string; departure?: string }>();
  const { refresh: refreshCustomerTours } = useTours();
  const scope = useBackOffice();
  const platform = scope.mode === 'platform';
  const agencyId = scope.agencyId;

  const [bookings, setBookings] = useState<AdminBooking[] | null>(null);
  const [tours, setTours] = useState<AdminTour[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // รายชื่อผู้เดินทาง: โหลดเฉพาะตอนดูทีละรอบ (จำนวนการจองไม่มาก)
  const byDeparture = !!params.tour && !!params.departure;
  const [travellers, setTravellers] = useState<Record<string, Traveller[]>>({});
  const [travError, setTravError] = useState<string | null>(null);
  const [addonsBy, setAddonsBy] = useState<Record<string, BookingAddon[]>>({});

  const load = useCallback(async () => {
    const [b, t] = await Promise.all([
      listBookings({ tourId: params.tour, departure: params.departure, agencyId }),
      listTours(agencyId),
    ]);
    return { b, t };
  }, [params.tour, params.departure, agencyId]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      load().then(({ b, t }) => {
        if (cancelled) return;
        setError(b.error ?? t.error);
        if (b.data) setBookings(b.data);
        if (t.data) setTours(t.data);
        if (b.data && byDeparture) {
          listTravellers(b.data.map((x) => x.id)).then((res) => {
            if (cancelled) return;
            setTravError(res.error);
            const map: Record<string, Traveller[]> = {};
            for (const tr of res.data ?? []) (map[tr.booking_id] ??= []).push(tr);
            setTravellers(map);
          });
          listBookingAddons(b.data.map((x) => x.id)).then((map) => {
            if (!cancelled) setAddonsBy(map);
          });
        }
      });
      return () => {
        cancelled = true;
      };
    }, [load, byDeparture]),
  );

  const change = async (id: string, status: 'paid' | 'cancelled') => {
    setBusyId(id);
    setError(null);
    const res = await setBookingStatus(id, status);
    if (res.error) setError(res.error);
    const { b } = await load();
    if (b.data) setBookings(b.data);
    setBusyId(null);
    if (status === 'cancelled') refreshCustomerTours(); // ที่นั่งถูกคืน
  };

  const tourTitle = (id: string) => tours.find((t) => t.id === id)?.title ?? id;
  const list = (bookings ?? []).filter((b) => filter === 'all' || b.status === filter);
  const scoped = params.tour
    ? `${tourTitle(params.tour)}${params.departure ? ` · ${formatThaiDate(params.departure)}` : ''}`
    : undefined;

  const active = (bookings ?? []).filter((b) => b.status !== 'cancelled');
  const people = active.reduce((n, b) => n + b.adults + b.children, 0);
  const named = active.reduce((n, b) => n + (travellers[b.id]?.length ?? 0), 0);
  const dietaryCount = active.reduce((n, b) => n + (travellers[b.id] ?? []).filter((x) => x.dietary).length, 0);

  // ทุกที่นั่งที่ยังไม่ยกเลิก: คนที่ยังไม่กรอกชื่อจะเป็นแถว "(ยังไม่กรอก)"
  const manifest: ManifestRow[] = active.flatMap((b) => {
    const list = travellers[b.id] ?? [];
    const total = b.adults + b.children;
    return Array.from({ length: total }, (_, i) => {
      const tr = list[i];
      const kind = tr?.kind ?? (i < b.adults ? 'adult' : 'child');
      return {
        code: b.code,
        status: FILTER_LABEL[b.status as Filter] ?? b.status,
        contactName: b.contact_name,
        contactPhone: b.contact_phone,
        seq: i + 1,
        kind,
        name: tr?.full_name ?? '(ยังไม่กรอก)',
        age: tr?.age ?? null,
        dietary: tr?.dietary ?? '',
        checkedIn: !!b.checked_in_at,
        addons: (addonsBy[b.id] ?? []).map(addonLine).join(', '),
      };
    });
  });
  // รวมบริการเสริมทั้งรอบ เช่น รถรับส่ง 5 ท่าน (ไว้เตรียมรถ/ห้อง)
  const addonSummary = Object.entries(
    active.reduce<Record<string, number>>((acc, b) => {
      for (const a of addonsBy[b.id] ?? []) acc[a.title] = (acc[a.title] ?? 0) + (a.unit === 'person' ? a.qty : 1);
      return acc;
    }, {}),
  );
  const download = () =>
    exportManifest(`รายชื่อ-${params.tour}-${params.departure}`, manifest);

  return (
    <AdminScreen title="การจอง" subtitle={scoped ?? 'ทุกทัวร์'}>
      {scoped && (
        <View style={styles.rowStart}>
          <SmallButton title="ดูการจองทุกทัวร์" onPress={() => router.setParams({ tour: '', departure: '' })} />
        </View>
      )}
      {error && <Banner kind="error">{error}</Banner>}

      <ChipGroup
        options={FILTERS}
        value={filter}
        onChange={setFilter}
        label={(f) =>
          `${FILTER_LABEL[f]} (${(bookings ?? []).filter((b) => f === 'all' || b.status === f).length})`
        }
      />
      {scoped && bookings && (
        <Text style={styles.muted}>
          ผู้เดินทางที่ยังไม่ยกเลิก {people} ท่าน จาก {active.length} การจอง
        </Text>
      )}

      {byDeparture && bookings && active.length > 0 && (
        <Card
          title="รายชื่อผู้เดินทาง"
          right={<SmallButton title={Platform.OS === 'web' ? 'ดาวน์โหลด CSV' : 'แชร์รายชื่อ'} variant="marigold" onPress={download} />}>
          {travError ? (
            <Banner kind="error">{travError}</Banner>
          ) : (
            <Text style={named < people ? styles.warn : styles.muted}>
              กรอกชื่อแล้ว {named}/{people} ท่าน
              {dietaryCount > 0 ? ` · มีเรื่องอาหาร ${dietaryCount} ท่าน` : ''}
              {named < people ? ' · ลูกค้าที่ยังไม่กรอกจะเห็นปุ่มเตือนในตั๋ว' : ''}
            </Text>
          )}
          {addonSummary.length > 0 && (
            <Text style={styles.body}>
              บริการเสริม: {addonSummary.map(([title, n]) => `${title} ${n}`).join(' · ')}
            </Text>
          )}
          <Text style={styles.muted}>
            ไฟล์มีชื่อ อายุ อาหาร เลขที่จอง และเบอร์ผู้ติดต่อ ใช้ทำประกันและจัดรถได้ (ข้อมูลส่วนตัวของลูกค้า เก็บให้ปลอดภัย)
          </Text>
        </Card>
      )}

      {bookings === null && <Text style={styles.muted}>กำลังโหลด…</Text>}
      {bookings !== null && list.length === 0 && <Text style={styles.muted}>ไม่มีรายการ</Text>}

      {list.map((b) => (
        <Card key={b.id}>
          <View style={styles.head}>
            <View style={styles.flex}>
              <Text style={styles.name}>{b.contact_name}</Text>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`โทรหา ${b.contact_name}`}
                onPress={() => Linking.openURL(`tel:${b.contact_phone}`)}
                hitSlop={6}>
                <Text style={styles.phone}>{formatPhone(b.contact_phone)}</Text>
              </Pressable>
            </View>
            <StatusPill status={b.status} label={b.checked_in_at ? 'เช็กอินแล้ว' : undefined} />
          </View>
          <Text style={styles.body}>
            {tourTitle(b.tour_id)} · ออกเดินทาง {formatShortThaiDate(b.departure)}
          </Text>
          <Text style={styles.muted}>
            ผู้ใหญ่ {b.adults} · เด็ก {b.children} · {formatBaht(b.total)} · {b.code} · จองเมื่อ{' '}
            {formatShortThaiDate(b.created_at.slice(0, 10))}
            {b.discount_pct ? ` · ดีล -${b.discount_pct}%` : ''}
          </Text>
          {byDeparture && b.status !== 'cancelled' && (
            <Text style={styles.body}>
              {travellers[b.id]?.length
                ? travellers[b.id]
                    .map((x) => `${x.full_name}${x.kind === 'child' ? ` (เด็ก ${x.age ?? '-'} ปี)` : ''}${x.dietary ? ` · ${x.dietary}` : ''}`)
                    .join('\n')
                : 'ยังไม่ได้กรอกชื่อผู้เดินทาง'}
            </Text>
          )}
          {byDeparture && (addonsBy[b.id]?.length ?? 0) > 0 && (
            <Text style={styles.muted}>บริการเสริม: {addonsBy[b.id].map(addonLine).join(', ')}</Text>
          )}
          {b.status === 'cancelled' && b.refund_amount != null && (
            <Text style={styles.body}>
              {b.cancelled_by === 'customer' ? 'ลูกค้ายกเลิกเอง' : 'ยกเลิกโดยหลังบ้าน'} · คืนเงิน {formatBaht(b.refund_amount)}
              {b.agency_payout > 0 ? ` · เอเจนซียังได้รับ ${formatBaht(b.agency_payout)}` : ''}
            </Text>
          )}
          {b.status !== 'cancelled' && (
            <Text style={styles.muted}>
              {platform
                ? `ค่าคอมมิชชัน ${formatBaht(b.commission)} · ต้องโอนให้เอเจนซี ${formatBaht(b.agency_payout)}`
                : `คุณจะได้รับ ${formatBaht(b.agency_payout)} (หักค่าคอมมิชชัน ${formatBaht(b.commission)})`}
            </Text>
          )}
          {(platform ? b.status !== 'cancelled' : b.status === 'pending') && (
            <View style={styles.actions}>
              {platform && b.status === 'pending' && (
                <SmallButton
                  title="ยืนยันรับเงินแล้ว"
                  variant="marigold"
                  confirm="แตะอีกครั้งเพื่อยืนยัน"
                  disabled={busyId === b.id}
                  onPress={() => change(b.id, 'paid')}
                />
              )}
              <SmallButton
                title={b.status === 'paid' ? 'ยกเลิกและคืนเงินเต็มจำนวน' : 'ยกเลิกการจอง'}
                variant="danger"
                confirm={
                  b.status === 'paid'
                    ? `แตะอีกครั้ง: คืนเงิน ${formatBaht(b.total)} ให้ลูกค้า`
                    : 'แตะอีกครั้ง: ยกเลิกและคืนที่นั่ง'
                }
                disabled={busyId === b.id}
                onPress={() => change(b.id, 'cancelled')}
              />
            </View>
          )}
        </Card>
      ))}
    </AdminScreen>
  );
}

function formatPhone(p: string) {
  return p.length === 10 ? `${p.slice(0, 3)}-${p.slice(3, 6)}-${p.slice(6)}` : p;
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    rowStart: { flexDirection: 'row' },
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    name: { fontFamily: Font.displaySemi, fontSize: 16, lineHeight: 24, color: C.text },
    phone: { fontFamily: Font.medium, fontSize: 14, color: C.text, textDecorationLine: 'underline' },
    body: { fontFamily: Font.medium, fontSize: 14, lineHeight: 22, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    warn: { fontFamily: Font.medium, fontSize: 13, lineHeight: 20, color: C.warningFg },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  }),
);
