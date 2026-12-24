import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useTabBarSpace } from '@/components/app-tabs';
import { AgencyAvatar } from '@/components/agency-avatar';
import { DealCard, DepartureCard, NextTripCard } from '@/components/home-cards';
import { HERO_HEIGHT, HomeHero, type HeroOption, type HomeCategory } from '@/components/home-hero';
import { Font, MaxContentWidth } from '@/constants/theme';
import { CATEGORIES } from '@/data/tours';
import { useUnreadNotifications } from '@/hooks/use-unread-notifications';
import { agencyStats } from '@/lib/agencies';
import { bestDeal } from '@/lib/deals';
import { todayIso } from '@/lib/format';
import { DEFAULT_FILTERS, openDepartures, searchTours, type DurationRange, type SortKey } from '@/lib/tour-search';
import { useAuth } from '@/store/auth';
import { useBookings } from '@/store/bookings';
import { useTours } from '@/store/tours';
import { makeStyles, useAppTheme, useColors } from '@/theme/theme-provider';

const HOME_CATEGORIES = CATEGORIES.filter((c): c is HomeCategory => c !== 'ทั้งหมด');

/** หัวข้อรายการทริปของแต่ละหมวด */
const SOON_TITLE: Record<HomeCategory, string> = {
  ทะเล: 'ทะเลที่ใกล้ออก',
  ภูเขา: 'ดอยที่ใกล้ออก',
  เมือง: 'เมืองที่ใกล้ออก',
  ต่างประเทศ: 'ต่างประเทศที่ใกล้ออก',
};

/** ตรงกับตัวกรองจำนวนวันในหน้าค้นหา */
const DURATIONS: { id: Exclude<DurationRange, 'any'>; label: string; tint: 'tintCity' | 'tintSea' | 'tintHill' | 'tintAbroad' }[] = [
  { id: '1', label: '1', tint: 'tintCity' },
  { id: '2-3', label: '2-3', tint: 'tintSea' },
  { id: '4-5', label: '4-5', tint: 'tintHill' },
  { id: '6+', label: '6+', tint: 'tintAbroad' },
];

/** จำนวนวันจากวันนี้ถึงวันเดินทาง (วันที่แบบ YYYY-MM-DD) */
function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
}

/** เปิดหน้าค้นหา พร้อมค่าที่ต้องการ */
const openExplore = (params: Record<string, string> = {}) => router.navigate({ pathname: '/explore', params });

export default function HomeScreen() {
  const styles = useStyles();
  const C = useColors();
  const { scheme } = useAppTheme();
  const focused = useIsFocused();
  const bottomSpace = useTabBarSpace();
  const { width: screenW } = useWindowDimensions();
  const { tours, getTour } = useTours();
  const { bookings } = useBookings();
  const { configured, user } = useAuth();
  const unread = useUnreadNotifications();
  const [category, setCategory] = useState<HomeCategory>('ทะเล');
  const [pastHero, setPastHero] = useState(false);
  const today = todayIso();

  const inCategory = (c: HomeCategory, sort: SortKey) =>
    searchTours(tours, { ...DEFAULT_FILTERS, category: c, sort }, today).tours;

  // หมวดที่ไม่มีทัวร์จะไม่แสดง
  const options: HeroOption[] = HOME_CATEGORIES.flatMap((c) => {
    const [tour, second] = inCategory(c, 'recommended');
    return tour ? [{ category: c, tour, thumb: second ?? tour }] : [];
  });
  const selected = options.find((o) => o.category === category) ?? options[0];

  const soonest = selected
    ? inCategory(selected.category, 'soonest')
        .map((tour) => ({ tour, departure: openDepartures(tour, today).sort()[0] }))
        .filter((x) => x.departure)
        .slice(0, 8)
    : [];

  // ดีลไฟไหม้: เรียงตามดีลที่ใกล้หมดก่อน
  const deals = tours
    .flatMap((tour) => {
      const deal = bestDeal(tour);
      return deal ? [{ tour, deal }] : [];
    })
    .sort((a, b) => a.deal.endsAt - b.deal.endsAt)
    .slice(0, 10);

  const partners = agencyStats(tours);

  // ทริปถัดไปของผู้ใช้ (ชำระแล้วหรือรอชำระ) แสดงเป็นการ์ดลัดไปตั๋ว
  const next = bookings
    .filter((b) => b.status !== 'ยกเลิก' && b.departure >= today)
    .sort((a, b) => a.departure.localeCompare(b.departure))[0];
  const nextTour = next ? getTour(next.tourId) : undefined;

  const contentW = Math.min(screenW, MaxContentWidth);
  const cardW = Math.min(280, Math.round(contentW * 0.6));
  const dealW = deals.length > 1 ? Math.min(340, contentW - 64) : contentW - 40;

  return (
    <View style={styles.screen}>
      {/* บนรูปใช้ตัวอักษรขาว พอเลื่อนพ้นรูปแล้วกลับไปตามธีม */}
      {focused && <StatusBar style={selected && !pastHero ? 'light' : scheme === 'dark' ? 'light' : 'dark'} />}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}
        scrollEventThrottle={32}
        onScroll={(e) => setPastHero(e.nativeEvent.contentOffset.y > HERO_HEIGHT - 60)}>
        {selected && (
          <HomeHero
            options={options}
            selected={selected}
            onSelect={setCategory}
            onSearch={() => openExplore({ focus: String(Date.now()) })}
            unread={configured && user ? unread : null}
          />
        )}

        {next && nextTour && (
          <View style={styles.inner}>
            <NextTripCard booking={next} tour={nextTour} daysLeft={daysBetween(today, next.departure)} />
          </View>
        )}

        {selected && soonest.length > 0 && (
          <View style={styles.section}>
            <SectionHead
              title={SOON_TITLE[selected.category]}
              onSeeAll={() => openExplore({ category: selected.category, sort: 'soonest' })}
            />
            <FlatList
              // เปลี่ยนหมวดแล้วเริ่มดูจากใบแรกใหม่
              key={selected.category}
              horizontal
              data={soonest}
              keyExtractor={(x) => x.tour.id}
              renderItem={({ item }) => <DepartureCard tour={item.tour} departure={item.departure} width={cardW} />}
              showsHorizontalScrollIndicator={false}
              snapToInterval={cardW + 14}
              decelerationRate="fast"
              contentContainerStyle={styles.cards}
            />
          </View>
        )}

        {deals.length > 0 && (
          <View style={styles.section}>
            <SectionHead title="ดีลไฟไหม้" onSeeAll={() => openExplore({ deal: '1' })} />
            <FlatList
              horizontal
              data={deals}
              keyExtractor={(x) => x.tour.id}
              renderItem={({ item }) => <DealCard tour={item.tour} deal={item.deal} width={dealW} />}
              showsHorizontalScrollIndicator={false}
              snapToInterval={dealW + 14}
              decelerationRate="fast"
              contentContainerStyle={styles.cards}
            />
          </View>
        )}

        <View style={styles.section}>
          <SectionHead title="มีเวลากี่วัน" />
          <View style={[styles.inner, styles.durations]}>
            {DURATIONS.map((d) => (
              <Pressable
                key={d.id}
                accessibilityRole="button"
                accessibilityLabel={`ดูทริป ${d.label} วัน`}
                onPress={() => openExplore({ dur: d.id })}
                style={({ pressed }) => [styles.duration, { backgroundColor: C[d.tint] }, pressed && styles.pressed]}>
                <Text style={styles.durationBig} numberOfLines={1}>
                  {d.label}
                </Text>
                <Text style={styles.durationSmall}>วัน</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {partners.length > 1 && (
          <View style={styles.section}>
            <SectionHead title="คนที่จะพาคุณไป" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
              {partners.map((a) => (
                <Pressable
                  key={a.id}
                  accessibilityRole="link"
                  accessibilityLabel={`เอเจนซี ${a.name} ${a.tourCount} ทัวร์`}
                  onPress={() => router.push({ pathname: '/agency/[id]', params: { id: a.id } })}
                  style={({ pressed }) => [styles.partner, pressed && styles.pressed]}>
                  <AgencyAvatar id={a.id} name={a.name} size={56} logoUrl={a.logo} />
                  <View>
                    <Text style={styles.partnerName} numberOfLines={2}>
                      {a.name}
                    </Text>
                    <Text style={styles.partnerMeta}>
                      {a.tourCount} ทัวร์{a.reviews > 0 ? ` · ${a.rating.toFixed(1)} คะแนน` : ''}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
            <Text style={[styles.inner, styles.partnerMeta]}>ตรวจใบอนุญาตแล้วทุกเจ้า</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function SectionHead({ title, onSeeAll }: { title: string; onSeeAll?: () => void }) {
  const styles = useStyles();
  return (
    <View style={[styles.inner, styles.sectionHead]}>
      <Text style={styles.h2} accessibilityRole="header">
        {title}
      </Text>
      {onSeeAll && (
        <Pressable accessibilityRole="link" accessibilityLabel={`ดูทั้งหมด ${title}`} onPress={onSeeAll} hitSlop={12}>
          <Text style={styles.seeAll}>ดูทั้งหมด</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    // จอกว้าง (แท็บเล็ต/เว็บ): เนื้อหาทั้งหน้าอยู่กลางจอ
    content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: 30 },
    inner: { paddingHorizontal: 20 },
    pressed: { opacity: 0.8 },
    section: { gap: 14 },
    sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
    h2: { flexShrink: 1, fontFamily: Font.display, fontSize: 24, lineHeight: 34, color: C.text },
    seeAll: { fontFamily: Font.semi, fontSize: 14, lineHeight: 24, color: C.text },
    cards: { gap: 14, paddingHorizontal: 20 },
    durations: { flexDirection: 'row', gap: 10 },
    duration: { flex: 1, height: 96, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 22, justifyContent: 'space-between' },
    durationBig: { fontFamily: Font.display, fontSize: 28, lineHeight: 40, color: C.text },
    durationSmall: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.text },
    partner: { width: 116, gap: 10 },
    partnerName: { fontFamily: Font.displaySemi, fontSize: 15, lineHeight: 23, color: C.text },
    partnerMeta: { fontFamily: Font.regular, fontSize: 13, lineHeight: 21, color: C.muted },
  }),
);
