import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Corner } from '@/components/corner';
import { Icon } from '@/components/icon';
import { Scene } from '@/components/scene';
import { categoryTint, Font } from '@/constants/theme';
import type { Tour } from '@/data/tours';
import { useNow } from '@/hooks/use-now';
import { bestDeal, formatCountdown, type BestDeal } from '@/lib/deals';
import { formatBaht, formatDuration, splitThaiDate } from '@/lib/format';
import { useBookings } from '@/store/bookings';
import type { Booking } from '@/store/bookings';
import { makeStyles, useColors } from '@/theme/theme-provider';

const openTour = (id: string) => router.push({ pathname: '/tour/[id]', params: { id } });

/** การ์ดทริปที่มีวันออกเดินทางที่มุมรูป */
export function DepartureCard({ tour, departure, width }: { tour: Tour; departure: string; width: number }) {
  const styles = useStyles();
  const C = useColors();
  const { favorites, toggleFavorite } = useBookings();
  const saved = favorites.includes(tour.id);
  const deal = bestDeal(tour);
  const price = formatBaht(deal?.price ?? tour.price);
  const { day, month } = splitThaiDate(departure);
  const seats = tour.seatsLeft?.[departure];

  return (
    <View style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${tour.title} ออก ${day} ${month} ${formatDuration(tour.days, tour.nights)} ราคาเริ่มต้น ${price}`}
        onPress={() => openTour(tour.id)}
        style={({ pressed }) => [styles.dep, pressed && styles.pressed]}>
        <View style={[styles.depPhoto, { width, height: Math.round(width * 1.15) }]}>
          <Scene scene={tour.scene} image={tour.image} style={StyleSheet.absoluteFill} />
          <View style={styles.date}>
            <Text style={styles.dateText}>
              {day} {month}
            </Text>
          </View>
          <Corner size={18} color={C.bg} fill="topLeft" style={styles.dateBelow} />
        </View>
        <View>
          <Text style={styles.depTitle} numberOfLines={1}>
            {tour.title}
          </Text>
          <View style={styles.depRow}>
            <Text style={styles.muted}>{seats === undefined ? formatDuration(tour.days, tour.nights) : `ว่าง ${seats} ที่`}</Text>
            <Text style={styles.depPrice}>{price}</Text>
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? `เลิกบันทึก ${tour.title}` : `บันทึก ${tour.title}`}
        accessibilityState={{ selected: saved }}
        onPress={() => toggleFavorite(tour.id)}
        style={styles.heart}>
        <Icon name="heart" size={20} color={saved ? C.heartOn : C.onGlass} filled={saved} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

/** การ์ดดีลไฟไหม้ นับถอยหลังเวลาที่เหลือ */
export function DealCard({ tour, deal, width }: { tour: Tour; deal: BestDeal; width: number }) {
  const styles = useStyles();
  const left = deal.endsAt - useNow(1000);
  const { day, month } = splitThaiDate(deal.departure);
  if (left <= 0) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`ดีลไฟไหม้ ${tour.title} ลด ${deal.pct}% เหลือ ${formatBaht(deal.price)} ออก ${day} ${month}`}
      onPress={() => openTour(tour.id)}
      style={({ pressed }) => [styles.deal, { width }, pressed && styles.pressed]}>
      <View style={styles.dealText}>
        <View>
          <Text style={styles.dealSmall}>เหลือ {formatCountdown(left)}</Text>
          <Text style={[styles.dealPct, width < 320 && styles.dealPctSmall]} numberOfLines={1}>ลด {deal.pct}%</Text>
        </View>
        <View>
          <Text style={styles.dealTitle} numberOfLines={1}>
            {tour.place} {day} {month}
          </Text>
          <View style={styles.dealRow}>
            <Text style={styles.dealPrice}>{formatBaht(deal.price)}</Text>
            <Text style={styles.dealOld}>{formatBaht(tour.price)}</Text>
          </View>
        </View>
      </View>
      <Scene scene={tour.scene} image={tour.image} style={styles.dealPhoto} />
    </Pressable>
  );
}

/** ทริปถัดไปของผู้ใช้ หน้าตาแบบตั๋ว แตะแล้วไปตั๋วหรือหน้าชำระเงิน */
export function NextTripCard({ booking, tour, daysLeft }: { booking: Booking; tour: Tour; daysLeft: number }) {
  const styles = useStyles();
  const C = useColors();
  const unpaid = booking.status === 'รอชำระเงิน';
  const { day, month } = splitThaiDate(booking.departure);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`ทริปถัดไป ${tour.title} ${daysLeft === 0 ? 'วันนี้' : `อีก ${daysLeft} วัน`} ${unpaid ? 'ชำระเงินต่อ' : 'เปิดตั๋ว'}`}
      onPress={() => router.push({ pathname: unpaid ? '/pay/[id]' : '/ticket/[id]', params: { id: booking.id } })}
      style={({ pressed }) => [styles.next, { backgroundColor: categoryTint(C, tour.category) }, pressed && styles.pressed]}>
      <View style={styles.nextDays}>
        <Text style={styles.nextBig}>{daysLeft === 0 ? 'วันนี้' : daysLeft}</Text>
        {daysLeft > 0 && <Text style={styles.nextSmall}>วันจะได้ไป</Text>}
      </View>
      <View style={styles.nextLine} />
      <View style={styles.nextBody}>
        <Text style={styles.nextTitle} numberOfLines={1}>
          {tour.title}
        </Text>
        <Text style={styles.nextSmall} numberOfLines={1}>
          {day} {month} · {booking.adults + booking.children} คน
        </Text>
        <Text style={styles.nextAction}>{unpaid ? 'ชำระเงินต่อ' : 'เปิดตั๋ว'}</Text>
      </View>
      <View style={[styles.hole, { top: -11 }]} />
      <View style={[styles.hole, { bottom: -11 }]} />
    </Pressable>
  );
}

const STUB = 112;

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    pressed: { opacity: 0.85 },
    muted: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.muted },

    dep: { gap: 10 },
    // มุมซ้ายบนเป็นเหลี่ยม เพราะป้ายวันที่สีเดียวกับพื้นหลังทับอยู่
    depPhoto: { borderRadius: 26, borderTopLeftRadius: 0, overflow: 'hidden' },
    date: {
      position: 'absolute',
      left: -1,
      top: -1,
      height: 42,
      paddingLeft: 3,
      paddingRight: 16,
      justifyContent: 'center',
      borderBottomRightRadius: 20,
      backgroundColor: C.bg,
    },
    dateText: { fontFamily: Font.display, fontSize: 18, lineHeight: 28, color: C.text },
    dateBelow: { left: 0, top: 40 },
    depTitle: { fontFamily: Font.displaySemi, fontSize: 18, lineHeight: 28, color: C.text },
    depRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    depPrice: { fontFamily: Font.display, fontSize: 20, lineHeight: 30, color: C.text },
    heart: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 44,
      height: 44,
      borderRadius: 16,
      backgroundColor: C.glass,
      alignItems: 'center',
      justifyContent: 'center',
    },

    deal: { height: 196, borderRadius: 28, overflow: 'hidden', backgroundColor: C.feature, flexDirection: 'row' },
    dealText: { flex: 1, minWidth: 0, paddingVertical: 18, paddingLeft: 20, paddingRight: 8, justifyContent: 'space-between' },
    dealSmall: {
      fontFamily: Font.regular,
      fontSize: 14,
      lineHeight: 22,
      color: C.onFeature,
      fontVariant: ['tabular-nums'],
    },
    dealPct: { fontFamily: Font.display, fontSize: 42, lineHeight: 56, color: C.onFeature },
    dealPctSmall: { fontSize: 34 },
    dealTitle: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 26, color: C.onFeature },
    dealRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    dealPrice: { fontFamily: Font.display, fontSize: 24, lineHeight: 34, color: C.onFeature },
    dealOld: { fontFamily: Font.regular, fontSize: 14, color: C.onFeature, textDecorationLine: 'line-through' },
    dealPhoto: { width: '42%', height: 196, borderTopLeftRadius: 28, borderBottomLeftRadius: 28 },

    next: { height: 112, borderRadius: 24, overflow: 'hidden', flexDirection: 'row' },
    nextDays: { width: STUB, alignItems: 'center', justifyContent: 'center' },
    nextBig: { fontFamily: Font.display, fontSize: 34, lineHeight: 46, color: C.text },
    nextSmall: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.text },
    nextLine: { width: 0, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: C.text },
    nextBody: { flex: 1, minWidth: 0, paddingHorizontal: 18, justifyContent: 'center' },
    nextTitle: { fontFamily: Font.displaySemi, fontSize: 18, lineHeight: 28, color: C.text },
    nextAction: {
      fontFamily: Font.semi,
      fontSize: 15,
      lineHeight: 26,
      color: C.text,
      textDecorationLine: 'underline',
    },
    hole: { position: 'absolute', left: STUB - 10, width: 22, height: 22, borderRadius: 11, backgroundColor: C.bg },
  }),
);
