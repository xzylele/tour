import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Font } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { formatCountdown } from '@/lib/deals';
import { formatShortThaiDate } from '@/lib/format';
import { activeOffer, useMyWaitlist } from '@/lib/waitlist';
import { useTours } from '@/store/tours';
import { makeStyles, useColors } from '@/theme/theme-provider';

/** คิวรอที่นั่งของฉัน (ในหน้าทริปของฉัน) แตะแล้วไปหน้าจองรอบนั้น ไม่มีคิวจะไม่แสดงอะไร */
export function WaitlistList() {
  const styles = useStyles();
  const C = useColors();
  const { items } = useMyWaitlist();
  const { getTour } = useTours();
  const now = useNow(items.some((w) => w.status === 'offered') ? 1000 : 60000);
  if (items.length === 0) return null;

  return (
    <View style={styles.box}>
      <Text style={styles.title}>คิวรอที่นั่ง ({items.length})</Text>
      {items.map((w) => {
        const tour = getTour(w.tour_id);
        const offered = activeOffer(w, now);
        const status = offered
          ? `🎉 กันที่ไว้ให้ ${w.people} ที่ · จองภายใน ${formatCountdown(new Date(w.offer_expires_at!).getTime() - now)}`
          : w.status === 'offered'
            ? 'ที่ที่กันไว้หมดเวลาแล้ว'
            : `คิวที่ ${w.queue_position ?? '-'} · รอ ${w.people} ท่าน`;
        return (
          <Pressable
            key={w.id}
            accessibilityRole="button"
            accessibilityLabel={`${tour?.title ?? w.tour_id} ${formatShortThaiDate(w.departure)} ${status}`}
            onPress={() => router.push({ pathname: '/book/[id]', params: { id: w.tour_id, departure: w.departure } })}
            style={[styles.row, offered && styles.rowOffer]}>
            <View style={styles.flex}>
              <Text style={[styles.name, offered && styles.onMarigold]} numberOfLines={1}>
                {tour?.title ?? w.tour_id}
              </Text>
              <Text style={[styles.meta, offered && styles.onMarigold]}>
                {formatShortThaiDate(w.departure)} · {status}
              </Text>
            </View>
            <Icon name="arrowRight" size={18} color={offered ? C.onMarigold : C.muted} strokeWidth={2.2} />
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    box: { gap: 8 },
    title: { fontFamily: Font.displaySemi, fontSize: 16, lineHeight: 24, color: C.text },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderRadius: 20,
      backgroundColor: C.surface,
      paddingVertical: 12,
      paddingHorizontal: 16,
    },
    rowOffer: { backgroundColor: C.marigold },
    flex: { flex: 1, minWidth: 0 },
    name: { fontFamily: Font.semi, fontSize: 14, color: C.text },
    meta: { fontFamily: Font.regular, fontSize: 12, lineHeight: 18, color: C.muted },
    onMarigold: { color: C.onMarigold },
  }),
);
