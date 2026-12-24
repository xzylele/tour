import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AgencyAvatar } from '@/components/agency-avatar';
import { Icon } from '@/components/icon';
import { ReviewItem, Stars } from '@/components/reviews';
import { TourHeroCard } from '@/components/tour-hero-card';
import { TourListItem } from '@/components/tour-list-item';
import { HOME } from '@/constants/routes';
import { Font, MaxContentWidth } from '@/constants/theme';
import type { Tour } from '@/data/tours';
import { agencyStats } from '@/lib/agencies';
import { bestDeal } from '@/lib/deals';
import { todayIso } from '@/lib/format';
import { policyLines, POLICY_LABEL } from '@/lib/refunds';
import { getPublicAgency, listAgencyReviews, summarize, type PublicAgency, type Review } from '@/lib/reviews-api';
import { DEFAULT_FILTERS, openDepartures, searchTours, type SortKey } from '@/lib/tour-search';
import { useTours } from '@/store/tours';
import { makeStyles, useColors } from '@/theme/theme-provider';

type Loaded = { id: string; agency: PublicAgency | null; reviews: Review[] };
type CategoryTab = 'ทั้งหมด' | Tour['category'];

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'recommended', label: 'แนะนำ' },
  { key: 'price_asc', label: 'ราคาถูก' },
  { key: 'soonest', label: 'ออกเร็ว' },
  { key: 'rating', label: 'คะแนน' },
];

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const joinedLabel = (iso: string) => {
  const d = new Date(iso);
  return `${TH_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`;
};

// หน้าเอเจนซีสำหรับลูกค้า: ข้อมูลเอเจนซี ดีล ทัวร์ทั้งหมด นโยบายยกเลิก และรีวิว
// ออฟไลน์ (ไม่มี Supabase) ใช้ข้อมูลตัวอย่างใน data/agencies.ts เฉพาะส่วนที่เปิดเผยได้
export default function AgencyPage() {
  const styles = useStyles();
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tours } = useTours();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [category, setCategory] = useState<CategoryTab>('ทั้งหมด');
  const [sort, setSort] = useState<SortKey>('recommended');
  const [shared, setShared] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    Promise.all([getPublicAgency(id), listAgencyReviews(id)]).then(([agency, reviews]) => {
      if (!cancelled) setLoaded({ id, agency, reviews });
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const today = todayIso();
  const agencyTours = tours.filter((t) => t.agency?.id === id);
  const stats = agencyStats(agencyTours)[0];
  const data = loaded?.id === id ? loaded : null;
  const agency = data?.agency ?? null;
  // ชื่อจากทัวร์ใช้แสดงระหว่างโหลด
  const name = agency?.name ?? agencyTours[0]?.agency?.name;
  const reviews = data?.reviews ?? [];
  // ออนไลน์ใช้รีวิวจริง ออฟไลน์ใช้คะแนนสรุปของทัวร์
  const score = reviews.length > 0 ? summarize(reviews) : { avg: stats?.rating ?? 0, count: stats?.reviews ?? 0 };
  const deals = agencyTours.filter((t) => bestDeal(t));
  const titleOf = (tourId: string) => tours.find((t) => t.id === tourId)?.title;
  const cardW = Math.min(280, Math.round(Math.min(width, MaxContentWidth) * 0.7));

  const list = searchTours(
    agencyTours,
    { ...DEFAULT_FILTERS, category, sort },
    today,
  ).tours;

  const share = async () => {
    const url = Linking.createURL(`/agency/${id}`);
    try {
      await Share.share({ message: `${name ?? 'เอเจนซี'} บน TourDee\n${url}`, url });
    } catch {
      // บางเบราว์เซอร์ไม่รองรับการแชร์: คัดลอกลิงก์แทน
      await globalThis.navigator?.clipboard?.writeText(url).catch(() => {});
    }
    setShared(true);
  };

  if (data && !name) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
        <View style={styles.content}>
          <BackButton />
          <Text style={styles.h1}>ไม่พบเอเจนซีนี้</Text>
          <Text style={styles.muted}>เอเจนซีอาจปิดการขายชั่วคราว</Text>
        </View>
      </View>
    );
  }

  // จำนวนรีวิวแยกตามดาว (5 → 1)
  const dist = [5, 4, 3, 2, 1].map((s) => ({ s, n: reviews.filter((r) => r.rating === s).length }));
  const maxN = Math.max(1, ...dist.map((d) => d.n));

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40 }]}>
        <View style={styles.header}>
          <BackButton />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="แชร์หน้าเอเจนซีนี้"
            onPress={share}
            style={styles.shareBtn}>
            <Text style={styles.shareText}>{shared ? 'แชร์แล้ว ✓' : 'แชร์'}</Text>
          </Pressable>
        </View>

        <View style={styles.profile}>
          {id && name ? (
            <AgencyAvatar id={id} name={name} size={72} logoUrl={agency?.logo_url ?? agencyTours[0]?.agency?.logo} />
          ) : null}
          <View style={styles.flex}>
            <Text style={styles.h1} accessibilityRole="header">
              {name ?? 'กำลังโหลด…'}
            </Text>
            <View style={styles.verified}>
              <Icon name="check" size={14} color={C.successFg} strokeWidth={2.4} />
              <Text style={styles.verifiedText}>TourDee ตรวจสอบใบอนุญาตแล้ว</Text>
            </View>
          </View>
        </View>

        {agency?.description ? <Text style={styles.body}>{agency.description}</Text> : null}

        <View style={styles.facts}>
          {agency?.license_no ? <Fact label="ใบอนุญาตนำเที่ยว" value={`เลขที่ ${agency.license_no}`} /> : null}
          {agency?.created_at ? <Fact label="เข้าร่วม TourDee" value={joinedLabel(agency.created_at)} /> : null}
          {stats ? <Fact label="เชี่ยวชาญ" value={stats.categories.join(' · ')} /> : null}
        </View>

        <View style={styles.stats}>
          <Stat label="ทัวร์ที่เปิดขาย" value={`${agencyTours.length}`} />
          <Stat label="คะแนนเฉลี่ย" value={score.count > 0 ? `★ ${score.avg.toFixed(1)}` : '-'} />
          <Stat label="รีวิว" value={`${score.count}`} />
        </View>

        {deals.length > 0 && (
          <>
            <Text style={styles.h2}>🔥 ดีลไฟไหม้ของเอเจนซีนี้</Text>
            <FlatList
              horizontal
              data={deals}
              keyExtractor={(t) => t.id}
              renderItem={({ item }) => <TourHeroCard tour={item} width={cardW} height={Math.round(cardW * 1.1)} />}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.dealList}
              style={styles.bleed}
            />
          </>
        )}

        <Text style={styles.h2}>ทัวร์ทั้งหมด ({agencyTours.length})</Text>
        {stats && stats.categories.length > 1 && (
          <View style={styles.chips}>
            {(['ทั้งหมด', ...stats.categories] as CategoryTab[]).map((c) => (
              <Chip key={c} label={c} active={category === c} onPress={() => setCategory(c)} />
            ))}
          </View>
        )}
        {agencyTours.length > 1 && (
          <View style={styles.chips}>
            <Text style={styles.muted}>เรียง:</Text>
            {SORTS.map((s) => (
              <Chip key={s.key} small label={s.label} active={sort === s.key} onPress={() => setSort(s.key)} />
            ))}
          </View>
        )}
        {list.length === 0 ? (
          <Text style={styles.muted}>ตอนนี้ยังไม่มีทัวร์ที่เปิดขาย</Text>
        ) : (
          list.map((t) => <TourListItem key={t.id} tour={t} nextDeparture={openDepartures(t, today)[0]} />)
        )}

        {agency && (
          <View style={styles.policy}>
            <Text style={styles.h3}>นโยบายยกเลิก · {POLICY_LABEL[agency.cancel_policy]}</Text>
            {policyLines(agency.cancel_policy).map((l) => (
              <Text key={l} style={styles.policyLine}>
                • {l}
              </Text>
            ))}
            <Text style={styles.muted}>คืนเงินผ่าน TourDee ตามช่องทางที่ชำระ ยกเลิกเองได้ที่หน้า “ทริปของฉัน”</Text>
          </View>
        )}

        <View style={styles.reviewHead}>
          <Text style={styles.h2}>รีวิวจากผู้เดินทาง</Text>
          {score.count > 0 && <Stars value={score.avg} size={14} />}
        </View>
        {reviews.length > 0 && (
          <View style={styles.dist}>
            {dist.map((d) => (
              <View key={d.s} style={styles.distRow}>
                <Text style={styles.distLabel}>{d.s} ★</Text>
                <View style={styles.distTrack}>
                  <View style={[styles.distFill, { width: `${(d.n / maxN) * 100}%` }]} />
                </View>
                <Text style={styles.distCount}>{d.n}</Text>
              </View>
            ))}
          </View>
        )}
        {reviews.length === 0 ? (
          <Text style={styles.muted}>
            {score.count > 0 ? 'เชื่อมต่ออินเทอร์เน็ตเพื่ออ่านรีวิวทั้งหมด' : 'ยังไม่มีรีวิว'}
          </Text>
        ) : (
          <>
            {(showAll ? reviews : reviews.slice(0, 5)).map((r) => (
              <ReviewItem key={r.id} review={r} tourTitle={titleOf(r.tour_id)} agencyName={name} />
            ))}
            {reviews.length > 5 && !showAll && (
              <Pressable accessibilityRole="button" onPress={() => setShowAll(true)} style={styles.more}>
                <Text style={styles.moreText}>ดูรีวิวทั้งหมด ({reviews.length})</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function BackButton() {
  const styles = useStyles();
  const C = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="กลับ"
      onPress={() => (router.canGoBack() ? router.back() : router.replace(HOME))}
      style={styles.circleBtn}>
      <Icon name="back" size={20} color={C.text} strokeWidth={2.2} />
    </Pressable>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.fact}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

function Chip(props: { label: string; active: boolean; small?: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: props.active }}
      onPress={props.onPress}
      style={[styles.chip, props.small && styles.chipSmall, props.active && styles.chipActive]}>
      <Text style={[styles.chipText, props.active && styles.chipTextActive]}>{props.label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: 20, gap: 14 },
    flex: { flex: 1, minWidth: 0, gap: 6 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    circleBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    shareBtn: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: C.surface, justifyContent: 'center' },
    shareText: { fontFamily: Font.semi, fontSize: 14, color: C.text },
    profile: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    h1: { fontFamily: Font.display, fontSize: 24, lineHeight: 34, color: C.text },
    h2: { fontFamily: Font.displaySemi, fontSize: 18, lineHeight: 26, color: C.text, marginTop: 8 },
    h3: { fontFamily: Font.semi, fontSize: 15, lineHeight: 22, color: C.text },
    body: { fontFamily: Font.regular, fontSize: 15, lineHeight: 24, color: C.body },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    verified: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      paddingHorizontal: 10,
      height: 28,
      borderRadius: 14,
      backgroundColor: C.successBg,
    },
    verifiedText: { fontFamily: Font.medium, fontSize: 12, color: C.successFg },
    facts: { borderRadius: 20, backgroundColor: C.surface, paddingHorizontal: 14, paddingVertical: 4 },
    fact: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 12,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.track,
    },
    factValue: { fontFamily: Font.semi, fontSize: 13, lineHeight: 20, color: C.text, flexShrink: 1, textAlign: 'right' },
    stats: { flexDirection: 'row', gap: 8 },
    stat: { flex: 1, borderRadius: 20, backgroundColor: C.surface, padding: 12, gap: 2 },
    statValue: { fontFamily: Font.display, fontSize: 20, lineHeight: 30, color: C.text },
    bleed: { marginHorizontal: -20 },
    dealList: { gap: 12, paddingHorizontal: 20 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    chip: { height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: C.surface, justifyContent: 'center' },
    chipSmall: { height: 34, paddingHorizontal: 12, borderRadius: 17 },
    chipActive: { backgroundColor: C.selectedBg },
    chipText: { fontFamily: Font.medium, fontSize: 13, color: C.text },
    chipTextActive: { fontFamily: Font.semi, color: C.selectedFg },
    policy: { borderRadius: 20, backgroundColor: C.surface, padding: 16, gap: 4, marginTop: 8 },
    policyLine: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.body },
    reviewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    dist: { gap: 6 },
    distRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    distLabel: { fontFamily: Font.medium, fontSize: 12, color: C.muted, width: 28 },
    distTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: C.track, overflow: 'hidden' },
    distFill: { height: '100%', borderRadius: 4, backgroundColor: C.marigoldDot },
    distCount: { fontFamily: Font.medium, fontSize: 12, color: C.muted, width: 24, textAlign: 'right' },
    more: { height: 44, alignItems: 'center', justifyContent: 'center' },
    moreText: { fontFamily: Font.semi, fontSize: 14, color: C.text, textDecorationLine: 'underline' },
  }),
);
