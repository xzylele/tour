import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DealBadge } from '@/components/deal-badge';
import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { ReviewItem, Stars } from '@/components/reviews';
import { Scene } from '@/components/scene';
import { HOME } from '@/constants/routes';
import { Font, MaxContentWidth } from '@/constants/theme';
import { makeStyles, useColors } from '@/theme/theme-provider';
import { useTours } from '@/store/tours';
import { bestDeal, dealPct } from '@/lib/deals';
import { formatBaht, formatShortThaiDate, formatThaiDate } from '@/lib/format';
import { useBookings } from '@/store/bookings';
import { listTourReviews, type Review } from '@/lib/reviews-api';

const HERO_H = 336;

export default function TourDetailScreen() {
  const styles = useStyles();
  const C = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getTour } = useTours();
  const tour = getTour(id);
  const insets = useSafeAreaInsets();
  const { favorites, toggleFavorite } = useBookings();
  const [reviews, setReviews] = useState<{ tourId: string; list: Review[] } | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    listTourReviews(id).then((list) => {
      if (!cancelled) setReviews({ tourId: id, list });
    });
    return () => {
      cancelled = true;
    };
  }, [id, tour?.reviews]);
  const reviewList = reviews?.tourId === id ? reviews.list : [];

  if (!tour) {
    return (
      <View style={styles.center}>
        <Text style={styles.body}>ไม่พบทัวร์นี้</Text>
        <PrimaryButton title="กลับ" variant="ink" onPress={() => router.back()} />
      </View>
    );
  }

  const saved = favorites.includes(tour.id);
  const deal = bestDeal(tour);
  const barBottom = Math.max(insets.bottom, 16);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: barBottom + 72 + 28 }}>
        <Scene scene={tour.scene} image={tour.image} style={{ height: HERO_H }} />

        <View style={styles.sheet}>
          <View style={styles.inner}>
            <View style={styles.titleBlock}>
              <Text style={styles.h1} accessibilityRole="header">
                {tour.title}
              </Text>
              <Text style={styles.body}>{tour.location}</Text>
              {tour.agency && (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`ดูเอเจนซี ${tour.agency.name}`}
                  onPress={() => router.push({ pathname: '/agency/[id]', params: { id: tour.agency!.id } })}
                  hitSlop={8}
                  style={styles.agencyLink}>
                  <Text style={styles.agency}>จัดโดย {tour.agency.name}</Text>
                  <Icon name="arrowRight" size={14} color={C.text} />
                </Pressable>
              )}
            </View>

            <View style={styles.bento}>
              <View style={[styles.tile, styles.tileInk]}>
                <Text style={[styles.tileLabel, { color: C.mutedOnInk }]}>คะแนน</Text>
                <Text style={[styles.tileValue, { color: C.lime }]}>
                  {tour.reviews > 0 ? tour.rating.toFixed(1) : 'ใหม่'}
                </Text>
                <Text style={[styles.tileLabel, { color: C.mutedOnInk }]}>
                  {tour.reviews > 0 ? `${tour.reviews} รีวิว` : 'ยังไม่มีรีวิว'}
                </Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.tileLabel}>ระยะเวลา</Text>
                <Text style={styles.tileValue}>{tour.days} วัน</Text>
                <Text style={styles.tileLabel}>{tour.nights > 0 ? `${tour.nights} คืน` : 'ไป-กลับ'}</Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.tileLabel}>กรุ๊ปเล็ก</Text>
                <Text style={styles.tileValue}>≤ {tour.maxPerBooking}</Text>
                <Text style={styles.tileLabel}>ท่าน / การจอง</Text>
              </View>
            </View>

            {deal && (
              <View style={styles.dealCard}>
                <DealBadge deal={deal} />
                <Text style={styles.dealText}>
                  รอบ {formatThaiDate(deal.departure)} ลดเหลือ {formatBaht(deal.price)} / ท่าน (ปกติ {formatBaht(tour.price)})
                </Text>
              </View>
            )}

            <Text style={styles.paragraph}>{tour.description}</Text>

            <Text style={styles.h2}>ไฮไลต์</Text>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {tour.highlights.map((h) => (
              <View key={h} style={styles.chip}>
                <View style={styles.dot} />
                <Text style={styles.chipText}>{h}</Text>
              </View>
            ))}
          </ScrollView>

          <View style={styles.inner}>
            <Text style={styles.h2}>แผนการเดินทาง</Text>
            <View style={styles.days}>
              {tour.itinerary.map((d) => (
                <View key={d.day} style={styles.dayRow}>
                  <View style={styles.dayBadge}>
                    <Text style={styles.dayBadgeSmall}>วัน</Text>
                    <Text style={styles.dayBadgeNum}>{d.day}</Text>
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.dayTitle}>{d.title}</Text>
                    <Text style={styles.dayDetail}>{d.detail}</Text>
                  </View>
                </View>
              ))}
            </View>

            <Text style={styles.h2}>วันเดินทางที่เปิดจอง</Text>
            <Text style={styles.body}>
              {tour.departures
                .map((d) => formatShortThaiDate(d) + (dealPct(tour, d) > 0 ? ` (🔥 -${dealPct(tour, d)}%)` : ''))
                .join('  ·  ')}
            </Text>

            <View style={styles.reviewHead}>
              <Text style={styles.h2}>รีวิวจากผู้เดินทาง</Text>
              {tour.reviews > 0 && (
                <View style={styles.reviewScore}>
                  <Stars value={tour.rating} size={14} />
                  <Text style={styles.body}>
                    {tour.rating.toFixed(1)} ({tour.reviews})
                  </Text>
                </View>
              )}
            </View>
            {reviewList.length === 0 ? (
              <Text style={styles.body}>ยังไม่มีรีวิว ผู้ที่เดินทางกับทัวร์นี้แล้วรีวิวได้ที่หน้า ทริปของฉัน</Text>
            ) : (
              reviewList.map((r) => <ReviewItem key={r.id} review={r} agencyName={tour.agency?.name} />)
            )}
          </View>
        </View>
      </ScrollView>

      {/* ปุ่มลอยบนภาพ */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="กลับ"
        onPress={() => (router.canGoBack() ? router.back() : router.replace(HOME))}
        style={[styles.glassBtn, { top: insets.top + 8, left: 16 }]}>
        <Icon name="back" size={20} color={C.onGlass} strokeWidth={2.2} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? 'เลิกบันทึกทัวร์นี้' : 'บันทึกทัวร์นี้'}
        accessibilityState={{ selected: saved }}
        onPress={() => toggleFavorite(tour.id)}
        style={[styles.glassBtn, { top: insets.top + 8, right: 16 }]}>
        <Icon name="heart" size={20} color={saved ? C.heartOn : C.onGlass} filled={saved} strokeWidth={2} />
      </Pressable>

      {/* แถบราคา + ปุ่มจอง */}
      <View style={[styles.bar, { bottom: barBottom }]}>
        <View>
          <Text style={styles.barLabel}>
            {deal ? `เริ่มต้น / ท่าน · ปกติ ${formatBaht(tour.price)}` : 'เริ่มต้น / ท่าน'}
          </Text>
          <Text style={styles.barPrice}>{formatBaht(deal?.price ?? tour.price)}</Text>
        </View>
        <PrimaryButton
          title="เลือกวันและจอง"
          arrow
          onPress={() => router.push({ pathname: '/book/[id]', params: { id: tour.id } })}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((C) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    backgroundColor: C.bg,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  sheet: {
    marginTop: -40,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    backgroundColor: C.bg,
    paddingTop: 22,
    gap: 14,
  },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 14,
  },
  titleBlock: {
    gap: 2,
  },
  h1: {
    fontFamily: Font.display,
    fontSize: 26,
    lineHeight: 38,
    color: C.text,
  },
  h2: {
    fontFamily: Font.displaySemi,
    fontSize: 18,
    lineHeight: 26,
    color: C.text,
    marginTop: 6,
  },
  body: {
    fontFamily: Font.regular,
    fontSize: 14,
    lineHeight: 22,
    color: C.muted,
  },
  agency: {
    fontFamily: Font.semi,
    fontSize: 13,
    lineHeight: 20,
    color: C.text,
    marginTop: 2,
  },
  agencyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  reviewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  reviewScore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  paragraph: {
    fontFamily: Font.regular,
    fontSize: 15,
    lineHeight: 24,
    color: C.body,
  },
  bento: {
    flexDirection: 'row',
    gap: 8,
  },
  tile: {
    flex: 1,
    borderRadius: 20,
    backgroundColor: C.surface,
    padding: 12,
    gap: 2,
  },
  tileInk: {
    backgroundColor: C.elevated,
  },
  tileLabel: {
    fontFamily: Font.regular,
    fontSize: 12,
    color: C.muted,
  },
  tileValue: {
    fontFamily: Font.display,
    fontSize: 20,
    lineHeight: 30,
    color: C.text,
  },
  chips: {
    gap: 8,
    paddingHorizontal: 20,
  },
  chip: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: C.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.limeDot,
  },
  chipText: {
    fontFamily: Font.medium,
    fontSize: 14,
    color: C.text,
  },
  days: {
    gap: 8,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: C.surface,
  },
  dayBadge: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: C.limeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBadgeSmall: {
    fontFamily: Font.medium,
    fontSize: 10,
    lineHeight: 13,
    color: C.text,
  },
  dayBadgeNum: {
    fontFamily: Font.display,
    fontSize: 15,
    lineHeight: 19,
    color: C.text,
  },
  dayTitle: {
    fontFamily: Font.bold,
    fontSize: 15,
    lineHeight: 22,
    color: C.text,
  },
  dayDetail: {
    fontFamily: Font.regular,
    fontSize: 13,
    lineHeight: 20,
    color: C.muted,
  },
  glassBtn: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    maxWidth: MaxContentWidth - 32,
    alignSelf: 'center',
    height: 72,
    borderRadius: 36,
    backgroundColor: C.elevated,
    paddingLeft: 22,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  barLabel: {
    fontFamily: Font.regular,
    fontSize: 12,
    color: C.mutedOnInk,
  },
  dealCard: {
    gap: 8,
    padding: 14,
    borderRadius: 20,
    backgroundColor: C.surface,
  },
  dealText: {
    fontFamily: Font.semi,
    fontSize: 14,
    lineHeight: 21,
    color: C.text,
  },
  barPrice: {
    fontFamily: Font.display,
    fontSize: 22,
    lineHeight: 30,
    color: C.onElevated,
  },
}));
