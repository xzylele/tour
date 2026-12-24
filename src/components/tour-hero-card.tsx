import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DealBadge } from '@/components/deal-badge';
import { Icon } from '@/components/icon';
import { Scene } from '@/components/scene';
import { Font, Radius } from '@/constants/theme';
import type { Tour } from '@/data/tours';
import { bestDeal } from '@/lib/deals';
import { formatBaht, formatDuration } from '@/lib/format';
import { useBookings } from '@/store/bookings';
import { makeStyles, useColors } from '@/theme/theme-provider';

// การ์ดทัวร์ขนาดใหญ่: ภาพวิวเต็มการ์ด + แผงข้อความโปร่งแสงด้านล่าง
export function TourHeroCard({ tour, width, height }: { tour: Tour; width: number; height: number }) {
  const styles = useStyles();
  const C = useColors();
  const { favorites, toggleFavorite } = useBookings();
  const saved = favorites.includes(tour.id);
  const deal = bestDeal(tour);

  return (
    <View style={[styles.card, { width, height }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${tour.title} ${formatDuration(tour.days, tour.nights)} ราคาเริ่มต้น ${formatBaht(deal?.price ?? tour.price)}`}
        onPress={() => router.push({ pathname: '/tour/[id]', params: { id: tour.id } })}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && styles.pressed]}>
        <Scene scene={tour.scene} image={tour.image} style={StyleSheet.absoluteFill} />
        <View style={styles.panel}>
          <View style={styles.flex}>
            {tour.agency && (
              <Text style={styles.agency} numberOfLines={1}>
                โดย {tour.agency.name}
              </Text>
            )}
            <Text style={styles.title} numberOfLines={2}>
              {tour.title}
            </Text>
            <Text style={styles.meta}>
              {formatDuration(tour.days, tour.nights)} · เริ่ม{' '}
              {deal && <Text style={styles.strike}>{formatBaht(tour.price)}</Text>}
              {deal ? ' ' : ''}
              <Text style={styles.price}>{formatBaht(deal?.price ?? tour.price)}</Text>
            </Text>
          </View>
          <View style={styles.go}>
            <Icon name="arrowUpRight" size={18} color={C.onMarigold} strokeWidth={2.4} />
          </View>
        </View>
      </Pressable>

      <View style={styles.rating} pointerEvents="none">
        <Icon name="star" size={13} color={C.onGlass} />
        <Text style={styles.ratingText}>
          {tour.reviews > 0 ? tour.rating.toFixed(1) : 'ใหม่'} · {tour.place}
        </Text>
      </View>

      {deal && <DealBadge deal={deal} countdown={width >= 260} style={styles.deal} />}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? `เลิกบันทึก ${tour.title}` : `บันทึก ${tour.title}`}
        accessibilityState={{ selected: saved }}
        onPress={() => toggleFavorite(tour.id)}
        hitSlop={4}
        style={styles.heart}>
        <Icon name="heart" size={19} color={saved ? C.heartOn : C.onGlass} filled={saved} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((C) => StyleSheet.create({
  card: {
    borderRadius: Radius.big,
    overflow: 'hidden',
    backgroundColor: C.surface,
  },
  pressed: {
    opacity: 0.92,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  panel: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    borderRadius: 24,
    backgroundColor: C.glassDark,
    paddingVertical: 14,
    paddingLeft: 16,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontFamily: Font.displaySemi,
    fontSize: 17,
    lineHeight: 25,
    color: '#FFFFFF',
  },
  agency: {
    fontFamily: Font.semi,
    fontSize: 12,
    lineHeight: 18,
    color: C.marigold,
  },
  meta: {
    fontFamily: Font.regular,
    fontSize: 13,
    lineHeight: 20,
    color: '#DDE3E1',
  },
  price: {
    fontFamily: Font.bold,
    color: C.marigold,
  },
  strike: {
    textDecorationLine: 'line-through',
    color: '#B8C2BF',
  },
  deal: {
    position: 'absolute',
    top: 50,
    left: 14,
  },
  go: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.marigold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rating: {
    position: 'absolute',
    top: 14,
    left: 14,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: C.glass,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  ratingText: {
    fontFamily: Font.bold,
    fontSize: 13,
    color: C.onGlass,
  },
  heart: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));