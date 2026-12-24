import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabBarSpace } from '@/components/app-tabs';
import { CompareBar } from '@/components/compare-bar';
import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { TourListItem } from '@/components/tour-list-item';
import { TourMap } from '@/components/tour-map';
import { Font, MaxContentWidth } from '@/constants/theme';
import { CATEGORIES } from '@/data/tours';
import { fromPrice } from '@/lib/deals';
import { formatBaht, todayIso } from '@/lib/format';
import { REGIONS, regionAround, type MapPin, type MapRegion } from '@/lib/map-cluster';
import {
  activeFilterCount,
  agenciesOf,
  availableMonths,
  DURATION_LABEL,
  openDepartures,
  PRICE_LABEL,
  searchTours,
  SORT_LABEL,
  type CategoryFilter,
  type DurationRange,
  type PriceRange,
  type SortKey,
  type TourFilters,
} from '@/lib/tour-search';
import { useBookings } from '@/store/bookings';
import { useTours } from '@/store/tours';
import { makeStyles, useAppTheme, useColors } from '@/theme/theme-provider';

// หน้า "ค้นหาทัวร์": ค้นหาแบบพิมพ์ภาษาคน + ตัวกรอง + เรียงลำดับ
// ตัวกรองเก็บไว้ใน URL (?category=ทะเล&price=lt5k...) จึงแชร์ลิงก์ผลค้นหาบนเว็บได้ และหน้าแรกส่งค่ามาได้

type Params = {
  q?: string;
  category?: string;
  price?: string;
  dur?: string;
  month?: string;
  agency?: string;
  rating?: string;
  sort?: string;
  /** '1' = เฉพาะดีลไฟไหม้ */
  deal?: string;
  /** '1' = เฉพาะทัวร์ที่กดหัวใจไว้ */
  saved?: string;
  /** 'map' = ดูบนแผนที่ */
  view?: string;
  /** เปลี่ยนค่าเมื่อต้องการให้ช่องค้นหาโฟกัส */
  focus?: string;
};

const PRICES = Object.keys(PRICE_LABEL) as PriceRange[];
const DURATIONS = Object.keys(DURATION_LABEL) as DurationRange[];
const SORTS = Object.keys(SORT_LABEL) as SortKey[];
const RATINGS = [0, 4, 4.5] as const;
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const SUGGESTIONS = ['ทะเล 3 วัน', 'ญี่ปุ่น', 'ไม่เกิน 5000', 'วันเดย์', 'เชียงใหม่', 'ยุโรป'];

type Area = 'fit' | 'thailand' | 'asia' | 'europe';
const AREAS: { key: Area; label: string }[] = [
  { key: 'thailand', label: 'ไทย' },
  { key: 'asia', label: 'เอเชีย' },
  { key: 'europe', label: 'ยุโรป' },
  { key: 'fit', label: 'ทุกทัวร์' },
];

const pick = <T extends string>(v: string | undefined, options: readonly T[], fallback: T): T =>
  v && (options as readonly string[]).includes(v) ? (v as T) : fallback;

function monthLabel(key: string) {
  const [y, m] = key.split('-').map(Number);
  return `${TH_MONTHS[m - 1]} ${String((y + 543) % 100).padStart(2, '0')}`;
}

function filtersFrom(p: Params, query: string): TourFilters {
  const rating = Number(p.rating);
  return {
    query,
    category: pick<CategoryFilter>(p.category, CATEGORIES, 'ทั้งหมด'),
    price: pick(p.price, PRICES, 'any'),
    duration: pick(p.dur, DURATIONS, 'any'),
    month: p.month && /^\d{4}-\d{2}$/.test(p.month) ? p.month : null,
    agencyId: p.agency || null,
    minRating: rating === 4 || rating === 4.5 ? rating : 0,
    dealsOnly: p.deal === '1',
    sort: pick(p.sort, SORTS, 'recommended'),
  };
}

export default function ExploreScreen() {
  const styles = useStyles();
  const C = useColors();
  const { scheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const bottomSpace = useTabBarSpace();
  const params = useLocalSearchParams<Params>();
  const { tours, loading } = useTours();
  const { favorites } = useBookings();
  const savedOnly = params.saved === '1';
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [sheet, setSheet] = useState(false);
  const mapMode = params.view === 'map';
  const [selected, setSelected] = useState<string | null>(null);
  const [area, setArea] = useState<{ key: Area; n: number }>({ key: 'thailand', n: 0 });

  // คำค้นเก็บในเครื่อง (พิมพ์ลื่น) แต่ถ้าหน้าอื่นส่ง ?q= มาใหม่ ให้ใช้ค่านั้น
  const [text, setText] = useState(params.q ?? '');
  const [syncedQ, setSyncedQ] = useState(params.q);
  if (params.q !== syncedQ) {
    setSyncedQ(params.q);
    setText(params.q ?? '');
  }

  useEffect(() => {
    if (params.focus) inputRef.current?.focus();
  }, [params.focus]);

  const filters = filtersFrom(params, text);
  const today = todayIso();
  // ทัวร์มีไม่กี่สิบรายการ คำนวณใหม่ทุกครั้งได้สบาย
  const pool = savedOnly ? tours.filter((t) => favorites.includes(t.id)) : tours;
  const { tours: results, parsed, monthKey } = searchTours(pool, filters, today);
  const months = availableMonths(tours, today);
  const agencies = agenciesOf(tours);
  const filterCount = activeFilterCount(filters);

  // แผนที่: เฉพาะทัวร์ที่มีพิกัด
  const mapped = results.filter((t) => t.coords);
  const pins: MapPin[] = mapped.map((t) => {
    const price = fromPrice(t);
    return { id: t.id, lat: t.coords!.lat, lng: t.coords!.lng, label: formatBaht(price), hot: price < t.price };
  });
  // ผลค้นหาเปลี่ยน (เปลี่ยนตัวกรอง) ให้แผนที่ซูมไปครอบทัวร์ที่เหลือ
  const pinKey = pins.map((p) => p.id).join(',');
  const [syncedPins, setSyncedPins] = useState(pinKey);
  if (pinKey !== syncedPins) {
    setSyncedPins(pinKey);
    const narrowed = filterCount > 0 || filters.category !== 'ทั้งหมด' || text.trim() !== '' || savedOnly;
    if (!loading && pins.length > 0) setArea((a) => ({ key: narrowed ? 'fit' : 'thailand', n: a.n + 1 }));
  }
  const mapRegion: MapRegion =
    area.key === 'fit' ? (regionAround(pins, 1.5) ?? REGIONS.thailand) : REGIONS[area.key];
  const selectedTour = mapped.find((t) => t.id === selected) ?? null;

  const set = (next: Partial<Record<keyof Params, string>>) => router.setParams(next);
  const clearAll = () => {
    setText('');
    set({ q: '', category: '', price: '', dur: '', month: '', agency: '', rating: '', sort: '', deal: '', saved: '' });
    setSelected(null);
  };

  // ป้ายตัวกรองที่เปิดอยู่ (แตะเพื่อเอาออก)
  const active: { key: string; label: string; clear: () => void }[] = [];
  if (filters.price !== 'any') active.push({ key: 'price', label: PRICE_LABEL[filters.price], clear: () => set({ price: '' }) });
  if (filters.duration !== 'any')
    active.push({ key: 'dur', label: DURATION_LABEL[filters.duration], clear: () => set({ dur: '' }) });
  if (filters.month) active.push({ key: 'month', label: `เดินทาง ${monthLabel(filters.month)}`, clear: () => set({ month: '' }) });
  if (filters.agencyId)
    active.push({
      key: 'agency',
      label: agencies.find((a) => a.id === filters.agencyId)?.name ?? 'เอเจนซี',
      clear: () => set({ agency: '' }),
    });
  if (savedOnly) active.push({ key: 'saved', label: '♥ ที่บันทึกไว้', clear: () => set({ saved: '' }) });
  if (filters.dealsOnly) active.push({ key: 'deal', label: '🔥 ดีลไฟไหม้', clear: () => set({ deal: '' }) });
  if (filters.minRating > 0)
    active.push({ key: 'rating', label: `★ ${filters.minRating} ขึ้นไป`, clear: () => set({ rating: '' }) });

  // สิ่งที่ระบบเข้าใจจากคำค้น
  const understood = [
    parsed.maxPrice !== undefined && parsed.minPrice !== undefined
      ? `${formatBaht(parsed.minPrice)} - ${formatBaht(parsed.maxPrice)}`
      : parsed.maxPrice !== undefined
        ? `ไม่เกิน ${formatBaht(parsed.maxPrice)}`
        : parsed.minPrice !== undefined
          ? `${formatBaht(parsed.minPrice)} ขึ้นไป`
          : null,
    parsed.days !== undefined ? (parsed.days === 1 ? 'วันเดียว' : `${parsed.days} วัน`) : null,
    parsed.month && !filters.month && monthKey ? `เดินทาง ${monthLabel(monthKey)}` : null,
  ].filter(Boolean);

  const header = (
    <View style={styles.header}>
      <Text style={styles.h1} accessibilityRole="header">
        ค้นหาทัวร์
      </Text>

      <View style={[styles.search, text.length > 0 && styles.searchOn]}>
        <Icon name="search" size={20} color={C.muted} strokeWidth={2} />
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={setText}
          placeholder="เช่น ทะเล 3 วัน ไม่เกิน 8000"
          placeholderTextColor={C.placeholder}
          returnKeyType="search"
          accessibilityLabel="ค้นหาทัวร์"
          keyboardAppearance={scheme}
          style={styles.searchInput}
        />
        {text.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ล้างคำค้นหา"
            onPress={() => setText('')}
            style={styles.clearBtn}>
            <Icon name="close" size={16} color={C.text} strokeWidth={2.4} />
          </Pressable>
        )}
      </View>

      {understood.length > 0 && <Text style={styles.understood}>ค้นหาแบบ: {understood.join(' · ')}</Text>}

      {!mapMode && text.length === 0 && filterCount === 0 && filters.category === 'ทั้งหมด' && (
        <View style={styles.wrap}>
          {SUGGESTIONS.map((s) => (
            <Pressable key={s} accessibilityRole="button" onPress={() => setText(s)} style={styles.suggest}>
              <Text style={styles.suggestText}>{s}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
        <Chip
          label={`♥ ที่บันทึกไว้${favorites.length > 0 ? ` (${favorites.length})` : ''}`}
          active={savedOnly}
          onPress={() => set({ saved: savedOnly ? '' : '1' })}
        />
        <Chip label="🔥 ดีลไฟไหม้" active={filters.dealsOnly} onPress={() => set({ deal: filters.dealsOnly ? '' : '1' })} />
        {CATEGORIES.map((c) => (
          <Chip key={c} label={c} active={c === filters.category} onPress={() => set({ category: c === 'ทั้งหมด' ? '' : c })} />
        ))}
      </ScrollView>

      <View style={styles.toolbar}>
        <Text style={styles.count} numberOfLines={1}>{loading ? 'กำลังโหลด…' : `${results.length} ทัวร์`}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`ตัวกรอง ${filterCount} รายการ`}
          onPress={() => setSheet(true)}
          style={styles.toolBtn}>
          <Icon name="filter" size={16} color={C.text} strokeWidth={2.2} />
          <Text style={styles.toolText}>ตัวกรอง</Text>
          {filterCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{filterCount}</Text>
            </View>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`เรียงตาม ${SORT_LABEL[filters.sort]}`}
          onPress={() => setSheet(true)}
          style={styles.toolBtn}>
          <Icon name="sort" size={16} color={C.text} strokeWidth={2.2} />
          <Text style={styles.toolText} numberOfLines={1}>
            {SORT_LABEL[filters.sort]}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mapMode ? 'ดูแบบรายการ' : 'ดูบนแผนที่'}
          onPress={() => {
            setSelected(null);
            set({ view: mapMode ? '' : 'map' });
          }}
          style={[styles.toolBtn, mapMode && styles.toolBtnOn]}>
          <Icon name="pin" size={16} color={mapMode ? C.selectedFg : C.text} strokeWidth={2.2} />
          <Text style={[styles.toolText, mapMode && styles.toolTextOn]}>{mapMode ? 'รายการ' : 'แผนที่'}</Text>
        </Pressable>
      </View>

      {active.length > 0 && (
        <View style={styles.wrap}>
          {active.map((a) => (
            <Pressable
              key={a.key}
              accessibilityRole="button"
              accessibilityLabel={`เอาตัวกรอง ${a.label} ออก`}
              onPress={a.clear}
              style={styles.activeChip}>
              <Text style={styles.activeText}>{a.label}</Text>
              <Icon name="close" size={12} color={C.selectedFg} strokeWidth={2.6} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );

  const filterSheet = (
    <FilterSheet
      visible={sheet}
      onClose={() => setSheet(false)}
      filters={filters}
      resultCount={results.length}
      months={months}
      agencies={agencies}
      set={set}
      onReset={() => set({ price: '', dur: '', month: '', agency: '', rating: '', sort: '', deal: '' })}
    />
  );

  if (mapMode) {
    const missing = results.length - mapped.length;
    const open = selectedTour ? openDepartures(selectedTour, today) : [];
    return (
      <View style={styles.screen}>
        <View style={[styles.mapHead, { paddingTop: insets.top + 12 }]}>{header}</View>
        <View style={styles.mapArea}>
          <TourMap
            pins={pins}
            selectedId={selected}
            onSelect={setSelected}
            region={mapRegion}
            regionKey={`${area.key}:${area.n}`}
            padding={{ top: 56, bottom: bottomSpace + 48 }}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.areaBar} contentContainerStyle={styles.areaRow}>
            {AREAS.map((a) => (
              <Pressable
                key={a.key}
                accessibilityRole="button"
                accessibilityLabel={`ซูมแผนที่ไปที่${a.label}`}
                onPress={() => setArea((s) => ({ key: a.key, n: s.n + 1 }))}
                style={styles.areaChip}>
                <Text style={styles.areaText}>{a.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View pointerEvents="box-none" style={[styles.mapFoot, { bottom: bottomSpace - 4 }]}>
            {selectedTour ? (
              <View style={styles.mapCard}>
                <View style={styles.flex}>
                  <TourListItem
                    tour={selectedTour}
                    nextDeparture={monthKey ? open.find((d) => d.startsWith(monthKey)) : open[0]}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="ปิดการ์ดทัวร์"
                  onPress={() => setSelected(null)}
                  style={styles.cardClose}>
                  <Icon name="close" size={14} color={C.text} strokeWidth={2.4} />
                </Pressable>
              </View>
            ) : (
              !loading && (
                <View style={styles.mapHint}>
                  <Text style={styles.mapHintText}>
                    {results.length === 0
                      ? 'ไม่พบทัวร์ที่ตรงกับที่ค้นหา'
                      : `แตะหมุดเพื่อดูทัวร์${missing > 0 ? ` · ${missing} ทัวร์ไม่มีตำแหน่งบนแผนที่` : ''}`}
                  </Text>
                </View>
              )
            )}
          </View>
        </View>
        {filterSheet}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={results}
        keyExtractor={(t) => t.id}
        renderItem={({ item }) => {
          const open = openDepartures(item, today);
          const next = monthKey ? open.find((d) => d.startsWith(monthKey)) : open[0];
          return <TourListItem tour={item} nextDeparture={next} />;
        }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          loading ? undefined : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>
                {savedOnly && favorites.length === 0 ? 'ยังไม่ได้บันทึกทัวร์ไว้' : 'ไม่พบทัวร์ที่ตรงกับที่ค้นหา'}
              </Text>
              <Text style={styles.emptyText}>
                {savedOnly && favorites.length === 0
                  ? 'กดรูปหัวใจบนทัวร์ที่ชอบ แล้วกลับมาดูรวมกันได้ที่นี่'
                  : 'ลองใช้คำที่สั้นลง หรือเอาตัวกรองบางอันออก'}
              </Text>
              <PrimaryButton title="ล้างการค้นหาทั้งหมด" variant="ink" onPress={clearAll} />
            </View>
          )
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.list, { paddingTop: insets.top + 12, paddingBottom: bottomSpace + 56 }]}
      />

      <CompareBar bottom={bottomSpace - 4} />
      {filterSheet}
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function FilterSheet(props: {
  visible: boolean;
  onClose: () => void;
  filters: TourFilters;
  resultCount: number;
  months: string[];
  agencies: { id: string; name: string; count: number }[];
  set: (next: Partial<Record<keyof Params, string>>) => void;
  onReset: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { filters: f, set } = props;

  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      <Pressable style={styles.backdrop} onPress={props.onClose} accessibilityLabel="ปิดตัวกรอง" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.sheetHead}>
          <Text style={styles.h2}>ตัวกรองและการเรียง</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="ปิด" onPress={props.onClose} style={styles.closeBtn}>
            <Icon name="close" size={18} color={C.text} strokeWidth={2.2} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.sheetBody}>
          <Section title="เรียงตาม">
            {SORTS.map((s) => (
              <Chip key={s} label={SORT_LABEL[s]} active={f.sort === s} onPress={() => set({ sort: s === 'recommended' ? '' : s })} />
            ))}
          </Section>

          <Section title="งบต่อท่าน">
            {PRICES.map((p) => (
              <Chip key={p} label={PRICE_LABEL[p]} active={f.price === p} onPress={() => set({ price: p === 'any' ? '' : p })} />
            ))}
          </Section>

          <Section title="ระยะเวลา">
            {DURATIONS.map((d) => (
              <Chip key={d} label={DURATION_LABEL[d]} active={f.duration === d} onPress={() => set({ dur: d === 'any' ? '' : d })} />
            ))}
          </Section>

          <Section title="เดือนที่อยากเดินทาง" hint="แสดงเฉพาะทัวร์ที่มีรอบว่างในเดือนนั้น">
            <Chip label="ทุกเดือน" active={f.month === null} onPress={() => set({ month: '' })} />
            {props.months.map((m) => (
              <Chip key={m} label={monthLabel(m)} active={f.month === m} onPress={() => set({ month: m })} />
            ))}
          </Section>

          <Section title="คะแนนรีวิว">
            {RATINGS.map((r) => (
              <Chip
                key={r}
                label={r === 0 ? 'ทั้งหมด' : `★ ${r} ขึ้นไป`}
                active={f.minRating === r}
                onPress={() => set({ rating: r === 0 ? '' : String(r) })}
              />
            ))}
          </Section>

          {props.agencies.length > 0 && (
            <Section title="เอเจนซี">
              <Chip label="ทุกเอเจนซี" active={f.agencyId === null} onPress={() => set({ agency: '' })} />
              {props.agencies.map((a) => (
                <Chip
                  key={a.id}
                  label={`${a.name} (${a.count})`}
                  active={f.agencyId === a.id}
                  onPress={() => set({ agency: a.id })}
                />
              ))}
            </Section>
          )}
        </ScrollView>

        <View style={styles.sheetFoot}>
          <Pressable accessibilityRole="button" onPress={props.onReset} style={styles.resetBtn}>
            <Text style={styles.resetText}>ล้างตัวกรอง</Text>
          </Pressable>
          <View style={styles.flex}>
            <PrimaryButton title={`ดู ${props.resultCount} ทัวร์`} arrow height={52} onPress={props.onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    flex: { flex: 1 },
    list: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: 20, gap: 12 },
    header: { gap: 14, marginBottom: 2 },
    h1: { fontFamily: Font.display, fontSize: 30, lineHeight: 42, color: C.text },
    h2: { fontFamily: Font.displaySemi, fontSize: 18, lineHeight: 26, color: C.text },
    search: {
      height: 56,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: 'transparent',
      backgroundColor: C.surface,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingLeft: 16,
      paddingRight: 6,
    },
    searchOn: { borderColor: C.text },
    searchInput: { flex: 1, minWidth: 0, height: '100%', fontFamily: Font.regular, fontSize: 16, color: C.text },
    clearBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: C.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    understood: { fontFamily: Font.medium, fontSize: 13, color: C.text, marginTop: -6, paddingHorizontal: 8 },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    suggest: {
      height: 36,
      paddingHorizontal: 14,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: C.track,
      justifyContent: 'center',
    },
    suggestText: { fontFamily: Font.medium, fontSize: 13, color: C.text },
    chipsRow: { gap: 8, paddingRight: 20 },
    chip: { height: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: C.track, backgroundColor: C.surface, justifyContent: 'center' },
    chipActive: { backgroundColor: C.selectedBg, borderColor: C.selectedBg },
    chipText: { fontFamily: Font.medium, fontSize: 14, color: C.text },
    chipTextActive: { fontFamily: Font.semi, color: C.selectedFg },
    toolbar: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    toolBtn: {
      height: 40,
      paddingHorizontal: 10,
      borderRadius: 12,
      backgroundColor: C.surface,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexShrink: 1,
    },
    toolText: { fontFamily: Font.semi, fontSize: 13, color: C.text },
    toolBtnOn: { backgroundColor: C.selectedBg },
    toolTextOn: { color: C.selectedFg },
    mapHead: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 12 },
    mapArea: { flex: 1 },
    areaBar: { position: 'absolute', top: 10, left: 0, right: 0, flexGrow: 0 },
    areaRow: { gap: 8, paddingHorizontal: 12 },
    areaChip: {
      height: 36,
      paddingHorizontal: 14,
      borderRadius: 18,
      backgroundColor: C.bg,
      justifyContent: 'center',
      boxShadow: '0 1px 4px rgba(0,0,0,0.18)',
    },
    areaText: { fontFamily: Font.semi, fontSize: 13, color: C.text },
    mapFoot: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
    mapCard: {
      width: '100%',
      maxWidth: 520,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 4,
      padding: 8,
      borderRadius: 24,
      backgroundColor: C.bg,
      boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
    },
    cardClose: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mapHint: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 18,
      backgroundColor: C.bg,
      boxShadow: '0 1px 4px rgba(0,0,0,0.18)',
    },
    mapHintText: { fontFamily: Font.medium, fontSize: 13, color: C.text },
    badge: {
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      paddingHorizontal: 5,
      backgroundColor: C.marigold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: { fontFamily: Font.bold, fontSize: 11, color: C.onMarigold },
    count: { flex: 1, fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    activeChip: {
      height: 32,
      paddingHorizontal: 12,
      borderRadius: 16,
      backgroundColor: C.selectedBg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    activeText: { fontFamily: Font.medium, fontSize: 12, color: C.selectedFg },
    empty: { alignItems: 'center', gap: 8, paddingVertical: 40 },
    emptyTitle: { fontFamily: Font.semi, fontSize: 16, color: C.text },
    emptyText: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted, textAlign: 'center' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
    sheet: {
      maxHeight: '86%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      backgroundColor: C.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingTop: 16,
    },
    sheetHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingBottom: 8,
    },
    closeBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetBody: { paddingHorizontal: 20, paddingBottom: 12, gap: 20 },
    section: { gap: 8 },
    sectionTitle: { fontFamily: Font.semi, fontSize: 15, color: C.text },
    hint: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted, marginTop: -4 },
    sheetFoot: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 20,
      paddingTop: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.track,
    },
    resetBtn: { height: 52, paddingHorizontal: 8, justifyContent: 'center' },
    resetText: { fontFamily: Font.semi, fontSize: 14, color: C.text, textDecorationLine: 'underline' },
  }),
);
