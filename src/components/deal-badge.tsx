import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Font } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { formatCountdown, type BestDeal } from '@/lib/deals';
import { makeStyles } from '@/theme/theme-provider';

/** ป้ายดีลไฟไหม้: "-20% · เหลือ 05:12:09" (นับถอยหลังทุกวินาที) */
export function DealBadge({
  deal,
  countdown = true,
  style,
}: {
  deal: BestDeal;
  countdown?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const now = useNow(countdown ? 1000 : 60_000);
  const left = deal.endsAt - now;
  if (left <= 0) return null;
  return (
    <View
      style={[styles.badge, style]}
      accessibilityLabel={`ดีลไฟไหม้ ลด ${deal.pct}% เหลือเวลา ${formatCountdown(left)}`}>
      <Text style={styles.text}>
        🔥 -{deal.pct}%{countdown ? ` · เหลือ ${formatCountdown(left)}` : ''}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    badge: {
      alignSelf: 'flex-start',
      height: 28,
      paddingHorizontal: 10,
      borderRadius: 14,
      backgroundColor: C.danger,
      justifyContent: 'center',
    },
    text: { fontFamily: Font.bold, fontSize: 12, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  }),
);
