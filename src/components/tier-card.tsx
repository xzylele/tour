import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Font } from '@/constants/theme';
import { nextTierHint, TIER_COLORS, tierProgress, type Membership } from '@/lib/membership';

// การ์ดระดับสมาชิก: ชื่อระดับ, เครดิตคืน %, แถบความคืบหน้าไประดับถัดไป
export function TierCard({ m, onPress, compact }: { m: Membership; onPress?: () => void; compact?: boolean }) {
  const col = TIER_COLORS[m.tier.key] ?? TIER_COLORS.member;
  const progress = tierProgress(m);
  const hint = nextTierHint(m);

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`ระดับสมาชิก ${m.tier.name} เครดิตคืน ${m.tier.cashback_pct}% ${hint ?? 'ระดับสูงสุดแล้ว'}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { backgroundColor: col.bg }, pressed && styles.pressed]}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={[styles.label, { color: col.accent }]}>ระดับสมาชิก</Text>
          <Text style={[styles.tier, { color: col.fg }]}>{m.tier.name}</Text>
        </View>
        <View style={[styles.badge, { borderColor: col.accent }]}>
          <Text style={[styles.badgeValue, { color: col.accent }]}>{m.tier.cashback_pct}%</Text>
          <Text style={[styles.badgeLabel, { color: col.fg }]}>เครดิตคืน</Text>
        </View>
      </View>

      <View
        style={[styles.track, { backgroundColor: 'rgba(255,255,255,0.18)' }]}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
        <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: col.accent }]} />
      </View>
      <Text style={[styles.hint, { color: col.fg }]}>{hint ?? 'คุณอยู่ระดับสูงสุดแล้ว ขอบคุณที่เดินทางกับเรา'}</Text>
      {!compact && (
        <Text style={[styles.small, { color: col.accent }]}>
          เดินทางแล้ว {m.trips} ทริป · ใช้จ่ายรวม ฿{m.spend.toLocaleString('th-TH')}
        </Text>
      )}
      {compact && onPress && <Text style={[styles.small, { color: col.accent }]}>ดูสิทธิ์ทั้งหมด →</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, padding: 20, gap: 10 },
  pressed: { opacity: 0.9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  label: { fontFamily: Font.medium, fontSize: 13 },
  tier: { fontFamily: Font.display, fontSize: 30, lineHeight: 40 },
  badge: { borderWidth: 1.5, borderRadius: 18, paddingVertical: 6, paddingHorizontal: 12, alignItems: 'center' },
  badgeValue: { fontFamily: Font.display, fontSize: 20, lineHeight: 26 },
  badgeLabel: { fontFamily: Font.regular, fontSize: 11 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  hint: { fontFamily: Font.medium, fontSize: 13, lineHeight: 20 },
  small: { fontFamily: Font.regular, fontSize: 12, lineHeight: 18 },
});
