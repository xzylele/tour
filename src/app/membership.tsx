import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner } from '@/components/admin-ui';
import { PrimaryButton } from '@/components/primary-button';
import { TierCard } from '@/components/tier-card';
import { HOME } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { useMembership } from '@/hooks/use-membership';
import { formatBaht, formatThaiDate } from '@/lib/format';
import { TIER_COLORS } from '@/lib/membership';
import { listWallet, WALLET_REASON, type WalletEntry } from '@/lib/referral';
import { useAuth } from '@/store/auth';
import { makeStyles } from '@/theme/theme-provider';

// ระดับสมาชิก: ระดับปัจจุบัน, เกณฑ์และสิทธิ์ทุกระดับ, ประวัติเครดิตคืน
export default function MembershipScreen() {
  const styles = useStyles();
  const { configured, user } = useAuth();
  const { data: m, error } = useMembership();
  const [history, setHistory] = useState<WalletEntry[]>([]);
  const newCashback = m?.new_cashback ?? 0;

  useEffect(() => {
    if (!m) return;
    let cancelled = false;
    listWallet(50).then((w) => {
      if (!cancelled) setHistory(w.filter((e) => e.reason === 'tier_cashback' || e.reason === 'tier_cashback_reversal'));
    });
    return () => {
      cancelled = true;
    };
  }, [m, newCashback]);

  if (!configured || !user) {
    return (
      <AdminScreen title="ระดับสมาชิก" backTo={HOME}>
        <Text style={styles.muted}>เข้าสู่ระบบเพื่อสะสมทริป เลื่อนระดับ และรับเครดิตคืนหลังเดินทาง</Text>
        <PrimaryButton title="เข้าสู่ระบบ" onPress={() => router.push('/login')} />
      </AdminScreen>
    );
  }

  return (
    <AdminScreen title="ระดับสมาชิก" subtitle="ยิ่งเที่ยว ยิ่งได้เครดิตคืน" backTo={HOME}>
      {error && <Banner kind="error">{error}</Banner>}
      {!m && !error && <Text style={styles.muted}>กำลังโหลด…</Text>}

      {m && (
        <>
          {newCashback > 0 && (
            <Banner kind="ok">ได้รับเครดิตคืนจากทริปที่เดินทางแล้ว {formatBaht(newCashback)} ใช้ลดค่าทัวร์ได้ตอนจอง</Banner>
          )}
          <TierCard m={m} />

          <View style={styles.stats}>
            <Stat label="เครดิตคงเหลือ" value={formatBaht(Math.max(m.balance, 0))} />
            <Stat label="ได้เครดิตคืนรวม" value={formatBaht(m.cashback_total)} />
          </View>

          <View style={styles.card}>
            <Text style={styles.h2}>สิทธิ์แต่ละระดับ</Text>
            {m.tiers.map((t) => {
              const current = t.key === m.tier.key;
              const col = TIER_COLORS[t.key] ?? TIER_COLORS.member;
              return (
                <View key={t.key} style={[styles.tierRow, current && styles.tierRowOn]}>
                  <View style={[styles.dot, { backgroundColor: col.bg, borderColor: col.accent }]} />
                  <View style={styles.flex}>
                    <Text style={styles.tierName}>
                      {t.name}
                      {current ? ' · ระดับของคุณ' : ''}
                    </Text>
                    <Text style={styles.muted}>
                      {t.min_trips === 0
                        ? 'สมัครสมาชิกก็ได้เลย'
                        : `เดินทาง ${t.min_trips} ทริป หรือใช้จ่ายรวม ${formatBaht(t.min_spend)}`}
                    </Text>
                  </View>
                  <Text style={styles.pct}>{t.cashback_pct}%</Text>
                </View>
              );
            })}
          </View>

          <View style={styles.card}>
            <Text style={styles.h2}>ได้เครดิตคืนยังไง</Text>
            <Text style={styles.line}>• หลังวันเดินทาง ได้เครดิตคืนตาม % ของระดับ คิดจากเงินที่จ่ายจริง (ไม่รวมส่วนที่จ่ายด้วยเครดิต)</Text>
            <Text style={styles.line}>• ทริปที่เดินทางตั้งแต่ {formatThaiDate(m.cashback_from)} เป็นต้นไป</Text>
            <Text style={styles.line}>• นับระดับจากทริปที่ชำระแล้วและเดินทางแล้ว ไม่ลดระดับ ทริปที่ยกเลิกไม่นับ</Text>
            <Text style={styles.line}>• ใช้เครดิตลดค่าทัวร์ได้ไม่เกิน {m.cap_pct}% ของยอดแต่ละการจอง</Text>
          </View>

          {history.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.h2}>ประวัติเครดิตคืน</Text>
              {history.map((w) => (
                <View key={w.id} style={styles.histRow}>
                  <View style={styles.flex}>
                    <Text style={styles.tierName}>{WALLET_REASON[w.reason]}</Text>
                    <Text style={styles.muted}>
                      {new Date(w.created_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })}
                    </Text>
                  </View>
                  <Text style={[styles.amount, w.amount > 0 && styles.plus]}>
                    {w.amount > 0 ? '+' : '-'}
                    {formatBaht(Math.abs(w.amount))}
                  </Text>
                </View>
              ))}
            </View>
          )}

          <PrimaryButton title="ชวนเพื่อน รับเครดิตเพิ่ม" variant="muted" onPress={() => router.push('/invite')} />
        </>
      )}
    </AdminScreen>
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
    flex: { flex: 1, minWidth: 0 },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    h2: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 25, color: C.text },
    card: { borderRadius: 24, backgroundColor: C.surface, padding: 16, gap: 10 },
    stats: { flexDirection: 'row', gap: 8 },
    stat: { flex: 1, borderRadius: 18, backgroundColor: C.surface, padding: 14 },
    statValue: { fontFamily: Font.display, fontSize: 22, lineHeight: 30, color: C.text },
    tierRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 10 },
    tierRowOn: { backgroundColor: C.marigoldSoft },
    dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
    tierName: { fontFamily: Font.semi, fontSize: 15, lineHeight: 22, color: C.text },
    pct: { fontFamily: Font.display, fontSize: 20, lineHeight: 28, color: C.text },
    line: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.body },
    histRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    amount: { fontFamily: Font.semi, fontSize: 15, color: C.text },
    plus: { color: C.successFg },
  }),
);
