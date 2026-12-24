import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AgencyAvatar } from '@/components/agency-avatar';
import { DealBadge } from '@/components/deal-badge';
import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { PhotoStrip } from '@/components/review-photos';
import { ReviewItem, Stars } from '@/components/reviews';
import { TourGallery } from '@/components/tour-gallery';
import { HOME } from '@/constants/routes';
import { Font, MaxContentWidth } from '@/constants/theme';
import { makeStyles, useColors } from '@/theme/theme-provider';
import { useTours } from '@/store/tours';
import { bestDeal, dealPct } from '@/lib/deals';
import { formatBaht, formatThaiDate, todayIso } from '@/lib/format';
import { useBookings } from '@/store/bookings';
import { useCompare } from '@/store/compare';
import { listTourReviews, type Review } from '@/lib/reviews-api';
import { supabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/store/auth';

const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/** วันในสัปดาห์ วันที่ และเดือนแบบย่อ จากวันที่ YYYY-MM-DD */
function dateParts(iso: string): [string, string, string] {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return [DOW[dt.getUTCDay()], String(d), MON[m - 1]];
}

const HERO_H = 336;

export default function TourDetailScreen() {
  const styles = useStyles();
  const C = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getTour } = useTours();
  const tour = getTour(id);
  const insets = useSafeAreaInsets();
  const { favorites, toggleFavorite } = useBookings();
  const compare = useCompare();
  const { agency: myAgency } = useAuth();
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
  const [photosOnly, setPhotosOnly] = useState(false);
  const travellerPhotos = reviewList.flatMap((r) => (r.photos ?? []).map((path) => ({ path, caption: r.reviewer_name })));
  const withPhotos = reviewList.filter((r) => (r.photos?.length ?? 0) > 0).length;
  const shownReviews = photosOnly ? reviewList.filter((r) => (r.photos?.length ?? 0) > 0) : reviewList;

  if (!tour) {
    return (
      <View style={styles.center}>
        <Text style={styles.body}>ไม่พบทัวร์นี้</Text>
        <PrimaryButton title="กลับ" variant="ink" onPress={() => router.back()} />
      </View>
    );
  }

  const saved = favorites.includes(tour.id);
  const inCompare = compare.has(tour.id);
  const deal = bestDeal(tour);
  const barBottom = Math.max(insets.bottom, 12);
  const today = todayIso();
  const upcoming = tour.departures.filter((d) => d >= today).slice(0, 8);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: barBottom + 76 + 20 }}>
        <TourGallery scene={tour.scene} cover={tour.image} gallery={tour.gallery} height={HERO_H} />

        <View style={styles.sheet}>
          <View style={styles.inner}>
            <View style={styles.titleBlock}>
              <Text style={styles.h1} accessibilityRole="header">
                {tour.title}
              </Text>
              <Text style={styles.body}>{tour.location}</Text>
            </View>

            {tour.agency && (
              <View style={styles.agencyCard}>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`ดูเอเจนซี ${tour.agency.name}`}
                  onPress={() => router.push({ pathname: '/agency/[id]', params: { id: tour.agency!.id } })}
                  style={styles.agencyLink}>
                  <AgencyAvatar id={tour.agency.id} name={tour.agency.name} size={40} logoUrl={tour.agency.logo} />
                  <View style={styles.flex}>
                    <Text style={styles.agency} numberOfLines={1}>
                      {tour.agency.name}
                    </Text>
                    <Text style={styles.agencySub}>ผู้จัดทัวร์ · ดูทัวร์อื่น ๆ</Text>
                  </View>
                </Pressable>
                {supabaseConfigured && myAgency?.id !== tour.agency.id && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`ถามเอเจนซี ${tour.agency.name} เกี่ยวกับทัวร์นี้`}
                    onPress={() =>
                      router.push({
                        pathname: '/chat/[id]',
                        params: { id: 'new', agency: tour.agency!.id, tour: tour.id },
                      })
                    }
                    style={({ pressed }) => [styles.askBtn, pressed && { opacity: 0.6 }]}>
                    <Icon name="chat" size={16} color={C.text} />
                    <Text style={styles.askText}>ถามเอเจนซี</Text>
                  </Pressable>
                )}
              </View>
            )}

            <View style={styles.bento}>
              <View style={[styles.tile, styles.tileInk]}>
                <Text style={[styles.tileLabel, { color: C.mutedOnInk }]}>คะแนน</Text>
                <Text style={[styles.tileValue, { color: C.marigold }]}>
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

            {upcoming.length > 0 && (
              <View style={styles.dateBlock}>
                <Text style={styles.h3}>เลือกวันเดินทาง</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateRow}>
                  {upcoming.map((d) => {
                    const seats = tour.seatsLeft?.[d];
                    const full = seats !== undefined && seats <= 0;
                    const pct = dealPct(tour, d);
                    const [dow, day, mon] = dateParts(d);
                    return (
                      <Pressable
                        key={d}
                        accessibilityRole="button"
                        accessibilityLabel={`จองรอบ ${formatThaiDate(d)}${full ? ' เต็มแล้ว' : ''}`}
                        onPress={() => router.push({ pathname: '/book/[id]', params: { id: tour.id, departure: d } })}
                        style={({ pressed }) => [styles.dateChip, full && styles.dateFull, pressed && { opacity: 0.7 }]}>
                        <Text style={styles.dateSmall}>
                          {dow} {mon}
                        </Text>
                        <Text style={styles.dateDay}>{day}</Text>
                        <Text style={[styles.dateSmall, pct > 0 && !full && styles.dateDeal]}>
                          {full ? 'เต็ม' : pct > 0 ? `ลด ${pct}%` : seats !== undefined ? `เหลือ ${seats}` : 'ว่าง'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <View style={styles.compareRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: inCompare }}
                accessibilityLabel={inCompare ? 'เอาออกจากการเปรียบเทียบ' : 'เพิ่มในการเปรียบเทียบ'}
                disabled={!inCompare && compare.full}
                onPress={() => compare.toggle(tour.id)}
                style={[styles.compareBtn, inCompare && styles.compareBtnOn, !inCompare && compare.full && styles.dim]}>
                <Text style={[styles.compareText, inCompare && styles.compareTextOn]}>
                  {inCompare ? '✓ อยู่ในการเปรียบเทียบ' : compare.full ? 'เปรียบเทียบเต็มแล้ว (3)' : '⇄ เปรียบเทียบ'}
                </Text>
              </Pressable>
              {compare.ids.length > 0 && (
                <Pressable accessibilityRole="button" onPress={() => router.push('/compare')} style={styles.compareLink}>
                  <Text style={styles.compareLinkText}>ดูตาราง ({compare.ids.length})</Text>
                </Pressable>
              )}
            </View>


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
            {travellerPhotos.length > 0 && (
              <View style={styles.photoBlock}>
                <Text style={styles.photoTitle}>รูปจากนักเดินทางจริง ({travellerPhotos.length})</Text>
                <PhotoStrip photos={travellerPhotos} size={96} label="รูปจากนักเดินทาง" />
              </View>
            )}
            {withPhotos > 0 && withPhotos < reviewList.length && (
              <View style={styles.reviewFilter} accessibilityRole="radiogroup" accessibilityLabel="กรองรีวิว">
                {[
                  { on: !photosOnly, label: `ทั้งหมด (${reviewList.length})`, set: false },
                  { on: photosOnly, label: `มีรูป (${withPhotos})`, set: true },
                ].map((f) => (
                  <Pressable
                    key={f.label}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: f.on }}
                    onPress={() => setPhotosOnly(f.set)}
                    style={[styles.filterChip, f.on && styles.filterChipOn]}>
                    <Text style={[styles.filterText, f.on && styles.filterTextOn]}>{f.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {reviewList.length === 0 ? (
              <Text style={styles.body}>ยังไม่มีรีวิว ผู้ที่เดินทางกับทัวร์นี้แล้วรีวิวได้ที่หน้า ทริปของฉัน</Text>
            ) : (
              shownReviews.map((r) => <ReviewItem key={r.id} review={r} agencyName={tour.agency?.name} />)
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
      <View style={[styles.bar, { paddingBottom: barBottom }]}>
        <View style={styles.barInner}>
          <View style={styles.flex}>
            <Text style={styles.barLabel}>
              {deal ? `เริ่มต้น / ท่าน · ปกติ ${formatBaht(tour.price)}` : 'เริ่มต้น / ท่าน'}
            </Text>
            <Text style={styles.barPrice}>{formatBaht(deal?.price ?? tour.price)}</Text>
          </View>
          <PrimaryButton
            title="จองเลย"
            variant="primary"
            arrow
            onPress={() => router.push({ pathname: '/book/[id]', params: { id: tour.id } })}
          />
        </View>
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
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compareBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: C.surface,
    justifyContent: 'center',
  },
  compareBtnOn: {
    backgroundColor: C.selectedBg,
  },
  compareText: {
    fontFamily: Font.semi,
    fontSize: 13,
    color: C.text,
  },
  compareTextOn: {
    color: C.selectedFg,
  },
  dim: {
    opacity: 0.5,
  },
  compareLink: {
    height: 40,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  compareLinkText: {
    fontFamily: Font.semi,
    fontSize: 13,
    color: C.text,
    textDecorationLine: 'underline',
  },
  dateBlock: { gap: 8 },
  h3: { fontFamily: Font.semi, fontSize: 16, lineHeight: 24, color: C.text },
  dateRow: { gap: 8 },
  dateChip: {
    width: 76,
    height: 80,
    borderRadius: 14,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateFull: { backgroundColor: C.bg, borderStyle: 'dashed', borderColor: C.dotted, opacity: 0.7 },
  dateSmall: { fontFamily: Font.regular, fontSize: 12, color: C.muted },
  dateDeal: { fontFamily: Font.semi, color: C.heartOn },
  dateDay: { fontFamily: Font.display, fontSize: 20, lineHeight: 28, color: C.text },
  agencyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.track,
    backgroundColor: C.surface,
  },
  agencySub: { fontFamily: Font.regular, fontSize: 12, color: C.muted },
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
    fontSize: 14,
    lineHeight: 20,
    color: C.text,
  },
  askBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.text,
  },
  askText: {
    fontFamily: Font.semi,
    fontSize: 14,
    color: C.text,
  },
  agencyLink: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reviewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  photoBlock: { gap: 8 },
  photoTitle: { fontFamily: Font.semi, fontSize: 14, color: C.text },
  reviewFilter: { flexDirection: 'row', gap: 8 },
  filterChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.track,
    backgroundColor: C.surface,
    justifyContent: 'center',
  },
  filterChipOn: { backgroundColor: C.selectedBg, borderColor: C.selectedBg },
  filterText: { fontFamily: Font.medium, fontSize: 13, color: C.text },
  filterTextOn: { color: C.selectedFg },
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
    backgroundColor: C.marigoldDot,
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
    backgroundColor: C.marigoldSoft,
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
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 20,
    backgroundColor: C.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.track,
  },
  barInner: {
    width: '100%',
    maxWidth: MaxContentWidth - 40,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  barLabel: {
    fontFamily: Font.regular,
    fontSize: 12,
    color: C.muted,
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
    color: C.text,
  },
}));
