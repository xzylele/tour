import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card, FormField, SmallButton } from '@/components/admin-ui';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import {
  createPayout,
  listAgencies,
  listBookings,
  listPayouts,
  markPayoutPaid,
  OFFICIAL_AGENCY_ID,
  payoutSummary,
  type AdminAgency,
  type AdminBooking,
  type AdminPayout,
} from '@/lib/admin-api';
import { formatBaht, formatShortThaiDate, todayIso } from '@/lib/format';
import { makeStyles } from '@/theme/theme-provider';

type Data = { bookings: AdminBooking[]; payouts: AdminPayout[]; agencies: AdminAgency[] };

// รอบโอนเงินให้เอเจนซี
// - ผู้ดูแลแพลตฟอร์ม: ดูยอดค้างโอนของทุกเอเจนซี สร้างรอบโอน และบันทึกว่าโอนแล้ว
// - เอเจนซี: ดูยอดที่รอรับ และประวัติการรับเงิน
export default function AdminPayouts() {
  const styles = useStyles();
  const scope = useBackOffice();
  const platform = scope.mode === 'platform';
  const agencyId = scope.agencyId;
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [b, p, a] = await Promise.all([
      listBookings({ agencyId }),
      listPayouts(agencyId),
      platform ? listAgencies() : Promise.resolve({ data: [] as AdminAgency[], error: null }),
    ]);
    return { error: b.error ?? p.error ?? a.error, data: { bookings: b.data ?? [], payouts: p.data ?? [], agencies: a.data ?? [] } };
  }, [agencyId, platform]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      load().then((res) => {
        if (cancelled) return;
        setError(res.error);
        setData(res.data);
      });
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  const run = async (key: string, fn: () => Promise<{ error: string | null }>) => {
    setBusy(key);
    setError(null);
    const res = await fn();
    const next = await load();
    setData(next.data);
    setError(res.error ?? next.error);
    setBusy(null);
    return !res.error;
  };

  const today = todayIso();
  const pendingPayouts = (data?.payouts ?? []).filter((p) => p.status === 'pending');
  const history = (data?.payouts ?? []).filter((p) => p.status === 'paid');

  return (
    <AdminScreen
      title="รอบโอนเงิน"
      subtitle={platform ? 'โอนยอดขายให้เอเจนซี (หลังหักคอมมิชชัน)' : 'ยอดที่ได้รับจาก TourDee'}>
      {error && <Banner kind="error">{error}</Banner>}
      <Card>
        <Text style={styles.muted}>
          ยอดจะโอนได้เมื่อลูกค้าชำระแล้วและถึงวันเดินทางแล้ว เพื่อให้คืนเงินลูกค้าได้ถ้าทริปถูกยกเลิกก่อนเดินทาง
        </Text>
      </Card>
      {data === null && <Text style={styles.muted}>กำลังโหลด…</Text>}

      {data && platform && (
        <>
          <Text style={styles.h2}>ยอดค้างโอนแยกตามเอเจนซี</Text>
          {data.agencies
            .filter((a) => a.id !== OFFICIAL_AGENCY_ID && a.status !== 'pending' && a.status !== 'rejected')
            .map((a) => {
              const s = payoutSummary(
                data.bookings.filter((b) => b.agency_id === a.id),
                today,
              );
              return (
                <Card
                  key={a.id}
                  title={a.name}
                  right={
                    s.readyCount > 0 ? (
                      <SmallButton
                        title="สร้างรอบโอน"
                        variant="marigold"
                        confirm={`แตะอีกครั้ง: รวม ${formatBaht(s.readyAmount)}`}
                        disabled={busy !== null}
                        onPress={() => run(a.id, () => createPayout(a.id))}
                      />
                    ) : undefined
                  }>
                  <Text style={styles.body}>
                    โอนได้ตอนนี้ {formatBaht(s.readyAmount)} ({s.readyCount} การจอง)
                  </Text>
                  <Text style={styles.muted}>
                    รอถึงวันเดินทาง {formatBaht(s.upcomingAmount)} ({s.upcomingCount} การจอง)
                  </Text>
                </Card>
              );
            })}
        </>
      )}

      {data && !platform && (
        <View style={styles.stats}>
          {(() => {
            const s = payoutSummary(data.bookings, today);
            const waiting = pendingPayouts.reduce((n, p) => n + p.amount, 0);
            return (
              <>
                <Stat label="กำลังโอน" value={formatBaht(waiting)} />
                <Stat label="รอสร้างรอบโอน" value={formatBaht(s.readyAmount)} />
                <Stat label="รอถึงวันเดินทาง" value={formatBaht(s.upcomingAmount)} />
              </>
            );
          })()}
        </View>
      )}

      {data && (
        <>
          <Text style={styles.h2}>รอโอน ({pendingPayouts.length})</Text>
          {pendingPayouts.length === 0 && <Text style={styles.muted}>ไม่มีรายการ</Text>}
          {pendingPayouts.map((p) =>
            platform ? (
              <PendingPayoutCard
                key={p.id}
                payout={p}
                busy={busy !== null}
                onPaid={(ref) => run(p.id, () => markPayoutPaid(p.id, ref))}
              />
            ) : (
              <PayoutRow key={p.id} payout={p} showAgency={false} />
            ),
          )}

          <Text style={styles.h2}>โอนแล้ว ({history.length})</Text>
          {history.length === 0 && <Text style={styles.muted}>ยังไม่มีประวัติการโอน</Text>}
          {history.map((p) => (
            <PayoutRow key={p.id} payout={p} showAgency={platform} />
          ))}
        </>
      )}
    </AdminScreen>
  );
}

function PendingPayoutCard(props: {
  payout: AdminPayout;
  busy: boolean;
  onPaid: (reference: string) => Promise<boolean>;
}) {
  const styles = useStyles();
  const [ref, setRef] = useState('');
  const p = props.payout;
  return (
    <Card title={`${p.agencies?.name ?? 'เอเจนซี'} · ${formatBaht(p.amount)}`}>
      <Text style={styles.muted}>
        {p.bookings_count} การจอง · สร้างเมื่อ {formatShortThaiDate(p.created_at.slice(0, 10))}
      </Text>
      <Text style={styles.muted}>โอนเงินให้เอเจนซีผ่านธนาคารก่อน แล้วกรอกเลขอ้างอิงเพื่อบันทึก</Text>
      <View style={styles.row}>
        <View style={styles.flex}>
          <FormField label="เลขอ้างอิงการโอน" value={ref} onChangeText={setRef} autoCapitalize="characters" />
        </View>
        <View style={styles.btn}>
          <SmallButton
            title="บันทึกว่าโอนแล้ว"
            variant="marigold"
            disabled={props.busy || ref.trim().length < 3}
            onPress={() => props.onPaid(ref.trim())}
          />
        </View>
      </View>
    </Card>
  );
}

function PayoutRow({ payout: p, showAgency }: { payout: AdminPayout; showAgency: boolean }) {
  const styles = useStyles();
  return (
    <Card>
      <View style={styles.rowBetween}>
        <Text style={styles.body}>
          {showAgency && p.agencies ? `${p.agencies.name} · ` : ''}
          {formatBaht(p.amount)}
        </Text>
        <Text style={p.status === 'paid' ? styles.ok : styles.warn}>
          {p.status === 'paid' ? 'โอนแล้ว' : 'กำลังโอน'}
        </Text>
      </View>
      <Text style={styles.muted}>
        {p.bookings_count} การจอง · สร้าง {formatShortThaiDate(p.created_at.slice(0, 10))}
        {p.paid_at ? ` · โอน ${formatShortThaiDate(p.paid_at.slice(0, 10))}` : ''}
        {p.reference ? ` · อ้างอิง ${p.reference}` : ''}
      </Text>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 160 },
    h2: { fontFamily: Font.displaySemi, fontSize: 18, color: C.text, marginTop: 4 },
    body: { fontFamily: Font.semi, fontSize: 15, lineHeight: 22, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    ok: { fontFamily: Font.semi, fontSize: 13, color: C.successFg },
    warn: { fontFamily: Font.semi, fontSize: 13, color: C.warningFg },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    btn: { paddingBottom: 4 },
    stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    stat: { flexGrow: 1, flexBasis: 150, borderRadius: 24, backgroundColor: C.surface, padding: 16 },
    statValue: { fontFamily: Font.display, fontSize: 22, lineHeight: 32, color: C.text },
  }),
);
