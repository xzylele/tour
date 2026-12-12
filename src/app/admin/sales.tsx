import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card, ChipGroup, SmallButton } from '@/components/admin-ui';
import { HBarList, StackedBarChart, StatTile, type StackedDatum } from '@/components/charts';
import { ADMIN } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import { getSalesReport, listAgencies, type SalesBucket, type SalesReport } from '@/lib/admin-api';
import { formatBaht, todayIso } from '@/lib/format';
import { makeStyles } from '@/theme/theme-provider';

const RANGES = ['7d', '30d', '90d', '12m'] as const;
type Range = (typeof RANGES)[number];
const RANGE: Record<Range, { label: string; days: number; bucket: SalesBucket }> = {
  '7d': { label: '7 วัน', days: 7, bucket: 'day' },
  '30d': { label: '30 วัน', days: 30, bucket: 'day' },
  '90d': { label: '90 วัน', days: 90, bucket: 'week' },
  '12m': { label: '12 เดือน', days: 365, bucket: 'month' },
};

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
}

function bucketLabel(iso: string, bucket: SalesBucket): string {
  const d = Number(iso.slice(8, 10));
  const m = MONTHS[Number(iso.slice(5, 7)) - 1];
  if (bucket === 'month') return `${m} ${String(Number(iso.slice(0, 4)) + 543).slice(2)}`;
  return `${d} ${m}`;
}

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 1000) / 10}%` : '-');
// ตัวเลขบนแกนสั้น ๆ เช่น ฿12.5K
const short = (n: number) =>
  n >= 1e6 ? `฿${Math.round(n / 1e5) / 10}M` : n >= 1e3 ? `฿${Math.round(n / 100) / 10}K` : formatBaht(Math.round(n));

// รายงานยอดขาย: ผู้ดูแลดูทั้งแพลตฟอร์มหรือเลือกเอเจนซี, เอเจนซีเห็นเฉพาะของตัวเอง
// นับตามวันที่ลูกค้าชำระเงิน (เวลาไทย) รายได้สุทธิ = ยอดชำระ - ยอดคืนเงิน
export default function SalesScreen() {
  const styles = useStyles();
  const scope = useBackOffice();
  const platform = scope.mode === 'platform';
  const [range, setRange] = useState<Range>('30d');
  const [agency, setAgency] = useState<string>('all');
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [loaded, setLoaded] = useState<{ key: string; report: SalesReport | null; error: string | null } | null>(null);
  const [table, setTable] = useState(false);

  const agencyId = platform ? (agency === 'all' ? null : agency) : (scope.agencyId ?? null);
  const today = todayIso();
  const from = addDays(today, -(RANGE[range].days - 1));
  const key = `${agencyId}|${from}|${range}`;

  useEffect(() => {
    if (!platform) return;
    let cancelled = false;
    listAgencies().then((res) => {
      if (!cancelled && res.data) setAgencies(res.data.filter((a) => a.status === 'approved').map((a) => ({ id: a.id, name: a.name })));
    });
    return () => {
      cancelled = true;
    };
  }, [platform]);

  useEffect(() => {
    if (scope.mode === 'none') return;
    let cancelled = false;
    getSalesReport(agencyId, from, today, RANGE[range].bucket).then((res) => {
      if (!cancelled) setLoaded({ key, report: res.data, error: res.data === null ? res.error : null });
    });
    return () => {
      cancelled = true;
    };
    // key รวม agencyId, from, range แล้ว
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, scope.mode]);

  const data = loaded?.key === key ? loaded : null;
  const r = data?.report ?? null;
  const t = r?.totals;
  const names: [string, string] = platform && agencyId === null ? ['ส่วนของเอเจนซี', 'คอมมิชชัน TourDee'] : platform ? ['ส่วนของเอเจนซี', 'คอมมิชชัน'] : ['คุณได้รับ', 'ค่าคอมมิชชัน'];
  const series: StackedDatum[] =
    r?.series.map((p) => ({
      key: p.d,
      label: bucketLabel(p.d, r.bucket),
      values: [Math.max(0, p.net - p.commission), p.commission],
      detail: `${p.bookings} การจอง · ${p.seats} ที่นั่ง`,
    })) ?? [];

  return (
    <AdminScreen
      title="รายงานยอดขาย"
      subtitle={platform ? (agencyId ? agencies.find((a) => a.id === agencyId)?.name : 'ทั้งแพลตฟอร์ม') : scope.agency?.name}
      backTo={ADMIN}>
      <View style={styles.filters}>
        <ChipGroup options={RANGES} value={range} onChange={setRange} label={(v) => RANGE[v].label} />
        {platform && agencies.length > 0 && (
          <ChipGroup
            options={['all', ...agencies.map((a) => a.id)]}
            value={agency}
            onChange={setAgency}
            label={(v) => (v === 'all' ? 'ทุกเอเจนซี' : (agencies.find((a) => a.id === v)?.name ?? v))}
          />
        )}
      </View>

      {data?.error && <Banner kind="error">{data.error}</Banner>}
      {!data && <Text style={styles.muted}>กำลังโหลด…</Text>}

      {r && t && (
        <>
          <View style={styles.tiles}>
            <StatTile
              wide
              label="รายได้สุทธิ (หลังคืนเงิน)"
              value={formatBaht(t.net)}
              sub={`ยอดชำระ ${formatBaht(t.gross)} · คืนเงิน ${formatBaht(t.refunds)}${t.discounts > 0 ? ` · ส่วนลดดีล ${formatBaht(t.discounts)}` : ''}`}
            />
            <StatTile label={platform ? 'คอมมิชชัน' : 'ค่าคอมมิชชัน'} value={formatBaht(t.commission)} />
            <StatTile label={platform ? 'ต้องโอนให้เอเจนซี' : 'คุณได้รับ'} value={formatBaht(t.agency_payout)} />
            <StatTile label="การจองที่ชำระ" value={`${t.bookings}`} sub={`ที่นั่งที่ขายได้ ${t.seats} ที่`} />
            <StatTile
              label="อัตรายกเลิก"
              value={pct(t.cancelled, t.bookings)}
              sub={`ยกเลิก ${t.cancelled} จาก ${t.bookings} การจองที่ชำระ`}
            />
            <StatTile
              label="จองแต่ไม่ชำระ"
              value={pct(r.created.unpaid_cancelled, r.created.bookings)}
              sub={`${r.created.unpaid_cancelled} จาก ${r.created.bookings} การจองที่สร้าง`}
            />
            <StatTile
              label="ที่นั่งขายแล้ว 30 วันข้างหน้า"
              value={pct(r.occupancy.next30_booked, r.occupancy.next30_total)}
              meter={r.occupancy.next30_total > 0 ? r.occupancy.next30_booked / r.occupancy.next30_total : 0}
              sub={`${r.occupancy.next30_booked} / ${r.occupancy.next30_total} ที่นั่ง`}
            />
          </View>

          <Card
            title="รายได้สุทธิ"
            right={<SmallButton title={table ? 'ดูเป็นกราฟ' : 'ดูเป็นตาราง'} onPress={() => setTable(!table)} />}>
            {t.bookings === 0 ? (
              <Text style={styles.muted}>ยังไม่มีการชำระเงินในช่วงนี้</Text>
            ) : table ? (
              <View>
                <View style={[styles.tr, styles.th]}>
                  <Text style={[styles.td, styles.tdFirst, styles.thText]}>ช่วง</Text>
                  <Text style={[styles.td, styles.thText]}>สุทธิ</Text>
                  <Text style={[styles.td, styles.thText]}>คอมมิชชัน</Text>
                  <Text style={[styles.td, styles.thText]}>จอง</Text>
                </View>
                {r.series
                  .filter((p) => p.bookings > 0)
                  .map((p) => (
                    <View key={p.d} style={styles.tr}>
                      <Text style={[styles.td, styles.tdFirst]}>{bucketLabel(p.d, r.bucket)}</Text>
                      <Text style={styles.td}>{formatBaht(p.net)}</Text>
                      <Text style={styles.td}>{formatBaht(p.commission)}</Text>
                      <Text style={styles.td}>{p.bookings}</Text>
                    </View>
                  ))}
              </View>
            ) : (
              <StackedBarChart data={series} seriesNames={names} format={short} />
            )}
          </Card>

          <Card title="ทัวร์ขายดี">
            {r.top_tours.length === 0 ? (
              <Text style={styles.muted}>ยังไม่มีข้อมูล</Text>
            ) : (
              <HBarList
                format={formatBaht}
                rows={r.top_tours.map((x) => ({
                  key: x.tour_id,
                  label: x.title,
                  value: x.net,
                  note: `${x.bookings} การจอง · ${x.seats} ที่นั่ง${x.cancelled > 0 ? ` · ยกเลิก ${x.cancelled}` : ''}`,
                }))}
              />
            )}
          </Card>

          {platform && agencyId === null && r.by_agency.length > 0 && (
            <Card title="แยกตามเอเจนซี">
              <HBarList
                format={formatBaht}
                rows={r.by_agency.map((x) => ({
                  key: x.agency_id,
                  label: x.name,
                  value: x.net,
                  note: `คอมมิชชัน ${formatBaht(x.commission)} · ${x.bookings} การจอง · ยกเลิก ${pct(x.cancelled, x.bookings)}`,
                }))}
              />
            </Card>
          )}

          <Text style={styles.muted}>
            นับตามวันที่ชำระเงิน (เวลาไทย) · ยกเลิกแล้วคิดเฉพาะส่วนที่ไม่ได้คืน · อัตรายกเลิกนับจากการจองที่ชำระในช่วงนี้
          </Text>
        </>
      )}
    </AdminScreen>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    filters: { gap: 8 },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tr: {
      flexDirection: 'row',
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.track,
    },
    th: { paddingTop: 0 },
    thText: { fontFamily: Font.semi, color: C.muted },
    td: { flex: 1, fontFamily: Font.regular, fontSize: 13, color: C.text, textAlign: 'right' },
    tdFirst: { textAlign: 'left' },
  }),
);
