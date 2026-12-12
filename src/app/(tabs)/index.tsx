import { router } from 'expo-router';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabBarSpace } from '@/components/app-tabs';
import { AgencyAvatar } from '@/components/agency-avatar';
import { Icon } from '@/components/icon';
import { TourHeroCard } from '@/components/tour-hero-card';
import { Font, MaxContentWidth } from '@/constants/theme';
import { makeStyles, useColors } from '@/theme/theme-provider';
import { CATEGORIES, type Tour } from '@/data/tours';
import { todayIso } from '@/lib/format';
import { agencyStats } from '@/lib/agencies';
import { bestDeal } from '@/lib/deals';
import { DEFAULT_FILTERS, searchTours, type SortKey } from '@/lib/tour-search';
import { useUnreadNotifications } from '@/hooks/use-unread-notifications';
import { useAuth } from '@/store/auth';
import { useTours } from '@/store/tours';

/** เปิดหน้าค้นหา พร้อมค่าที่ต้องการ */
const openExplore = (params: Record<string, string> = {}) => router.navigate({ pathname: '/explore', params });

export default function HomeScreen() {
  const styles = useStyles();
  const C = useColors();
  const insets = useSafeAreaInsets();
  const bottomSpace = useTabBarSpace();
  const { width: screenW } = useWindowDimensions();
  const { tours } = useTours();
  const { configured, user } = useAuth();
  const unread = useUnreadNotifications();
  const today = todayIso();
  const top = (sort: SortKey, n = 8) =>
    searchTours(tours, { ...DEFAULT_FILTERS, sort }, today).tours.slice(0, n);

  const recommended = top('recommended', 10);
  const soonest = top('soonest');
  const cheapest = top('price_asc');
  // ดีลไฟไหม้: เรียงตามดีลที่ใกล้หมดก่อน
  const deals = tours
    .map((t) => ({ t, d: bestDeal(t) }))
    .filter((x) => x.d !== null)
    .sort((a, b) => a.d!.endsAt - b.d!.endsAt)
    .map((x) => x.t)
    .slice(0, 10);
  const bestRated = tours.some((t) => t.reviews > 0) ? top('rating').filter((t) => t.reviews > 0) : [];

  const partners = agencyStats(tours);

  const cardW = Math.min(300, Math.round(Math.min(screenW, MaxContentWidth) * 0.74));
  const cardH = Math.round(cardW * 1.12);
  const smallW = Math.round(cardW * 0.72);
  const smallH = Math.round(smallW * 1.15);

  const section = (title: string, list: Tour[], sort: SortKey | 'deal', w: number, h: number) =>
    list.length === 0 ? null : (
      <View key={sort} style={styles.section}>
        <View style={[styles.inner, styles.sectionHead]}>
          <Text style={styles.h2}>{title}</Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`ดูทั้งหมด ${title}`}
            onPress={() => openExplore(sort === 'deal' ? { deal: '1' } : sort === 'recommended' ? {} : { sort })}
            hitSlop={8}>
            <Text style={styles.seeAll}>ดูทั้งหมด</Text>
          </Pressable>
        </View>
        <FlatList
          horizontal
          data={list}
          keyExtractor={(t) => t.id}
          renderItem={({ item }) => <TourHeroCard tour={item} width={w} height={h} />}
          showsHorizontalScrollIndicator={false}
          snapToInterval={w + 12}
          decelerationRate="fast"
          contentContainerStyle={styles.cards}
        />
      </View>
    );

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: bottomSpace }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        <View style={styles.inner}>
          <View style={styles.topRow}>
            <View style={styles.brand}>
              <View style={styles.brandDot}>
                <Icon name="compass" size={16} color={C.lime} strokeWidth={2.2} />
              </View>
              <Text style={styles.brandText}>TourDee</Text>
            </View>
            <View style={styles.topActions}>
              {configured && user && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={unread > 0 ? `แจ้งเตือน ยังไม่อ่าน ${unread} รายการ` : 'แจ้งเตือน'}
                  onPress={() => router.push('/notifications')}
                  style={styles.circleBtn}>
                  <Icon name="bell" size={20} color={C.text} />
                  {unread > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
                    </View>
                  )}
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="บัญชีของฉัน"
                onPress={() => router.navigate('/profile')}
                style={styles.circleBtn}>
                <Icon name="user" size={20} color={C.text} />
              </Pressable>
            </View>
          </View>

          <Text style={styles.h1} accessibilityRole="header">
            ออกเดินทาง{'\n'}
            <Text style={styles.highlight}> ครั้งต่อไป </Text> ที่ไหนดี?
          </Text>

          {/* แตะแล้วไปหน้าค้นหา (ค้นหา + ตัวกรองครบที่นั่น) */}
          <Pressable
            accessibilityRole="search"
            accessibilityLabel="ค้นหาทัวร์"
            onPress={() => openExplore({ focus: String(Date.now()) })}
            style={styles.search}>
            <Icon name="search" size={20} color={C.muted} strokeWidth={2} />
            <Text style={styles.searchPlaceholder} numberOfLines={1}>
              ค้นหาที่เที่ยว ทัวร์ หรือประเทศ
            </Text>
            <View style={styles.clearBtn}>
              <Icon name="arrowRight" size={16} color={C.accentBtnFg} strokeWidth={2.4} />
            </View>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}>
          {CATEGORIES.map((c) => (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityLabel={`ดูทัวร์หมวด${c}`}
              onPress={() => openExplore(c === 'ทั้งหมด' ? {} : { category: c })}
              style={[styles.chip, c === 'ทั้งหมด' && styles.chipActive]}>
              <Text style={[styles.chipText, c === 'ทั้งหมด' && styles.chipTextActive]}>
                {c === 'ทั้งหมด' ? `ทั้งหมด ${tours.length} ทัวร์` : c}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {section('🔥 ดีลไฟไหม้ ลดราคาจำกัดเวลา', deals, 'deal', cardW, cardH)}
        {section('ทัวร์แนะนำ', recommended, 'recommended', cardW, cardH)}

        {partners.length > 1 && (
          <View style={styles.section}>
            <View style={[styles.inner, styles.sectionHead]}>
              <Text style={styles.h2}>เอเจนซีพาร์ทเนอร์</Text>
              <Text style={styles.partnerNote}>ตรวจใบอนุญาตแล้วทุกเจ้า</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
              {partners.map((a) => (
                <Pressable
                  key={a.id}
                  accessibilityRole="link"
                  accessibilityLabel={`เอเจนซี ${a.name} ${a.tourCount} ทัวร์`}
                  onPress={() => router.push({ pathname: '/agency/[id]', params: { id: a.id } })}
                  style={({ pressed }) => [styles.partner, pressed && styles.pressed]}>
                  <AgencyAvatar id={a.id} name={a.name} size={52} />
                  <Text style={styles.partnerName} numberOfLines={2}>
                    {a.name}
                  </Text>
                  <Text style={styles.partnerMeta}>
                    {a.tourCount} ทัวร์{a.reviews > 0 ? ` · ★ ${a.rating.toFixed(1)}` : ''}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}
        {section('ออกเดินทางเร็ว ๆ นี้', soonest, 'soonest', smallW, smallH)}
        {section('ราคาสบายกระเป๋า', cheapest, 'price_asc', smallW, smallH)}
        {section('คะแนนรีวิวสูง', bestRated, 'rating', smallW, smallH)}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((C) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  content: {
    gap: 20,
  },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    height: 44,
    paddingLeft: 6,
    paddingRight: 16,
    borderRadius: 22,
    backgroundColor: C.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    fontFamily: Font.displaySemi,
    fontSize: 15,
    color: C.text,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topActions: { flexDirection: 'row', gap: 8 },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: C.lime,
    borderWidth: 2,
    borderColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: Font.semi, fontSize: 10, lineHeight: 12, color: C.onLime },
  h1: {
    fontFamily: Font.display,
    fontSize: 34,
    lineHeight: 50,
    color: C.text,
  },
  highlight: {
    backgroundColor: C.lime,
    color: C.onLime,
  },
  search: {
    height: 56,
    borderRadius: 28,
    backgroundColor: C.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 18,
    paddingRight: 6,
  },
  searchPlaceholder: {
    flex: 1,
    minWidth: 0,
    fontFamily: Font.regular,
    fontSize: 16,
    color: C.placeholder,
  },
  section: {
    gap: 12,
  },
  partnerNote: {
    fontFamily: Font.regular,
    fontSize: 13,
    color: C.muted,
  },
  partner: {
    width: 132,
    padding: 14,
    borderRadius: 24,
    backgroundColor: C.surface,
    alignItems: 'center',
    gap: 6,
  },
  partnerName: {
    fontFamily: Font.semi,
    fontSize: 14,
    lineHeight: 20,
    minHeight: 40,
    color: C.text,
    textAlign: 'center',
  },
  partnerMeta: {
    fontFamily: Font.regular,
    fontSize: 12,
    color: C.muted,
  },
  pressed: {
    opacity: 0.8,
  },
  seeAll: {
    fontFamily: Font.semi,
    fontSize: 14,
    color: C.text,
    textDecorationLine: 'underline',
  },
  clearBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.accentBtnBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: {
    gap: 8,
    paddingHorizontal: 20,
  },
  chip: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: C.surface,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: C.selectedBg,
  },
  chipText: {
    fontFamily: Font.medium,
    fontSize: 15,
    color: C.text,
  },
  chipTextActive: {
    fontFamily: Font.semi,
    color: C.selectedFg,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',

  },
  h2: {
    fontFamily: Font.displaySemi,
    fontSize: 20,
    color: C.text,
  },
  count: {
    fontFamily: Font.regular,
    fontSize: 14,
    color: C.muted,
  },
  cards: {
    gap: 12,
    paddingHorizontal: 20,
  },

}));
