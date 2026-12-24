import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Corner } from '@/components/corner';
import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { Scene } from '@/components/scene';
import { categoryTint, Font } from '@/constants/theme';
import type { Tour } from '@/data/tours';
import { bestDeal } from '@/lib/deals';
import { formatBaht, formatDuration } from '@/lib/format';
import { makeStyles, useColors } from '@/theme/theme-provider';

export type HomeCategory = Tour['category'];
/** หมวดหนึ่งปุ่ม: tour = ทริปที่โชว์เมื่อเลือก, thumb = รูปบนปุ่ม */
export type HeroOption = { category: HomeCategory; tour: Tour; thumb: Tour };

export const HERO_HEIGHT = 480;
const CORNER = 32;

/** ส่วนบนของหน้าแรก: รูปใหญ่ ชื่อที่ ราคา และปุ่มเลือกหมวด (สีพื้นเปลี่ยนตามหมวด) */
export function HomeHero({
  options,
  selected,
  onSelect,
  onSearch,
  unread,
}: {
  options: HeroOption[];
  selected: HeroOption;
  onSelect: (category: HomeCategory) => void;
  onSearch: () => void;
  /** จำนวนแจ้งเตือนที่ยังไม่อ่าน (null = ไม่แสดงปุ่ม) */
  unread: number | null;
}) {
  const styles = useStyles();
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { tour } = selected;
  const tint = categoryTint(C, selected.category);
  const deal = bestDeal(tour);

  return (
    <View style={[styles.root, { backgroundColor: tint }]}>
      <View style={styles.photo}>
        <Scene scene={tour.scene} image={tour.image} style={StyleSheet.absoluteFill} />
        {/* ไล่เงาด้านบนให้อ่านเวลาและแบตเตอรี่ของเครื่องได้บนรูปทุกแบบ */}
        <Svg width="100%" height={insets.top + 40} style={styles.shade} pointerEvents="none" aria-hidden>
          <Defs>
            <LinearGradient id="homeShade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#06181D" stopOpacity={0.55} />
              <Stop offset="1" stopColor="#06181D" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#homeShade)" />
        </Svg>

        <View style={[styles.top, { top: insets.top + 10 }]}>
          <Pressable
            accessibilityRole="search"
            accessibilityLabel="ค้นหาทัวร์"
            onPress={onSearch}
            style={({ pressed }) => [styles.search, pressed && styles.pressed]}>
            <Icon name="search" size={21} color={C.text} strokeWidth={2.2} />
            <Text style={styles.searchText} numberOfLines={1}>
              อยากไปเที่ยวไหน
            </Text>
          </Pressable>
          {unread !== null && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={unread > 0 ? `แจ้งเตือน ยังไม่อ่าน ${unread} รายการ` : 'แจ้งเตือน'}
              onPress={() => router.push('/notifications')}
              style={({ pressed }) => [styles.bell, pressed && styles.pressed]}>
              <Icon name="bell" size={22} color={C.text} />
              {unread > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
                </View>
              )}
            </Pressable>
          )}
        </View>

        {/* ยื่นลงไปทับพื้นสีด้านล่าง 4 จุด เพื่อไม่ให้เห็นรอยต่อ */}
        <View style={[styles.tab, { backgroundColor: tint }]}>
          <Text style={styles.place} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
            {tour.place}
          </Text>
          <Corner size={CORNER} color={tint} fill="bottomLeft" style={styles.tabCorner} />
        </View>
      </View>

      <View style={styles.info}>
        <View style={styles.flex}>
          <Text style={styles.title} numberOfLines={2}>
            {tour.title}
          </Text>
          <Text style={styles.meta}>{formatDuration(tour.days, tour.nights)}</Text>
          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatBaht(deal?.price ?? tour.price)}</Text>
            {deal && <Text style={styles.strike}>{formatBaht(tour.price)}</Text>}
          </View>
        </View>
        <PrimaryButton
          title="ดูทริปนี้"
          variant="primary"
          height={56}
          accessibilityLabel={`ดูทริป ${tour.title}`}
          onPress={() => router.push({ pathname: '/tour/[id]', params: { id: tour.id } })}
        />
      </View>

      <View style={styles.cats}>
        {options.map((o) => {
          const on = o.category === selected.category;
          return (
            <Pressable
              key={o.category}
              accessibilityRole="button"
              accessibilityLabel={`หมวด${o.category}`}
              accessibilityState={{ selected: on }}
              onPress={() => onSelect(o.category)}
              style={({ pressed }) => [styles.cat, pressed && styles.pressed]}>
              <View style={[styles.ring, on && styles.ringOn]}>
                <Scene scene={o.thumb.scene} image={o.thumb.image} style={styles.thumb} />
              </View>
              <Text style={styles.catText} numberOfLines={1}>
                {o.category}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    root: { borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden' },
    flex: { flex: 1, minWidth: 0 },
    pressed: { opacity: 0.85 },
    photo: { height: HERO_HEIGHT },
    shade: { position: 'absolute', top: 0, left: 0 },
    top: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', gap: 10 },
    search: {
      flex: 1,
      minWidth: 0,
      height: 54,
      paddingHorizontal: 16,
      borderRadius: 18,
      backgroundColor: C.surface,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    searchText: { flex: 1, fontFamily: Font.regular, fontSize: 16, lineHeight: 26, color: C.text },
    bell: {
      width: 54,
      height: 54,
      borderRadius: 18,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badge: {
      position: 'absolute',
      top: 6,
      right: 6,
      minWidth: 20,
      height: 20,
      paddingHorizontal: 5,
      borderRadius: 10,
      backgroundColor: C.action,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: { fontFamily: Font.semi, fontSize: 11, lineHeight: 16, color: C.onAction },
    tab: {
      position: 'absolute',
      left: 0,
      bottom: -4,
      maxWidth: '88%',
      paddingTop: 14,
      paddingBottom: 4,
      paddingLeft: 20,
      paddingRight: 28,
      borderTopRightRadius: 36,
    },
    tabCorner: { right: 1 - CORNER, bottom: 3 },
    place: { fontFamily: Font.display, fontSize: 52, lineHeight: 72, color: C.text },
    info: {
      paddingTop: 6,
      paddingHorizontal: 20,
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 14,
    },
    title: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 26, color: C.text },
    meta: { fontFamily: Font.regular, fontSize: 15, lineHeight: 24, color: C.text },
    priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    price: { fontFamily: Font.display, fontSize: 26, lineHeight: 38, color: C.text },
    strike: { fontFamily: Font.regular, fontSize: 14, color: C.text, textDecorationLine: 'line-through' },
    cats: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 20, paddingBottom: 22 },
    cat: { flex: 1, alignItems: 'center', gap: 6 },
    ring: { padding: 4, borderRadius: 26, borderWidth: 3, borderColor: 'transparent' },
    ringOn: { borderColor: C.text },
    thumb: { width: 64, height: 64, borderRadius: 19 },
    catText: { fontFamily: Font.displaySemi, fontSize: 14, lineHeight: 24, color: C.text },
  }),
);
