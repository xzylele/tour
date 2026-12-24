import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { Scene } from '@/components/scene';
import { Font, MaxContentWidth } from '@/constants/theme';
import type { Tour } from '@/data/tours';
import { bestDeal, fromPrice } from '@/lib/deals';
import { formatBaht, formatDuration, formatShortThaiDate, todayIso } from '@/lib/format';
import { POLICY_LABEL, type CancelPolicy } from '@/lib/refunds';
import { getPublicAgency } from '@/lib/reviews-api';
import { openDepartures } from '@/lib/tour-search';
import { MAX_COMPARE, useCompare } from '@/store/compare';
import { useTours } from '@/store/tours';
import { makeStyles, useColors } from '@/theme/theme-provider';

// เปรียบเทียบทัวร์ 2-3 ทัวร์แบบตาราง: ราคา ระยะเวลา รีวิว รอบว่าง นโยบายยกเลิก ฯลฯ
// ทัวร์ที่ดีที่สุดในแต่ละแถว (ถูกสุด / คะแนนสูงสุด) มีป้ายกำกับ ไม่ใช้สีอย่างเดียว

type Row = { label: string; cell: (t: Tour) => ReactNode; best?: string | null };

export default function CompareScreen() {
  const styles = useStyles();
  const C = useColors();
  const insets = useSafeAreaInsets();
  const compare = useCompare();
  const { getTour } = useTours();
  const tours = compare.ids.map((id) => getTour(id)).filter((t): t is Tour => !!t);
  const [width, setWidth] = useState(0);
  const [policies, setPolicies] = useState<Record<string, CancelPolicy>>({});

  // นโยบายยกเลิกของแต่ละเอเจนซี
  const agencyKey = [...new Set(tours.map((t) => t.agency?.id).filter(Boolean))].sort().join(',');
  useEffect(() => {
    if (!agencyKey) return;
    let cancelled = false;
    Promise.all(agencyKey.split(',').map((id) => getPublicAgency(id))).then((list) => {
      if (cancelled) return;
      const next: Record<string, CancelPolicy> = {};
      for (const a of list) if (a) next[a.id] = a.cancel_policy;
      setPolicies(next);
    });
    return () => {
      cancelled = true;
    };
  }, [agencyKey]);

  const today = todayIso();
  const prices = new Map(tours.map((t) => [t.id, fromPrice(t)]));
  const cheapest = tours.length > 1 ? minBy(tours, (t) => prices.get(t.id)!) : null;
  const rated = tours.filter((t) => t.reviews > 0);
  const topRated = rated.length > 1 ? minBy(rated, (t) => -t.rating) : null;
  const shortest = tours.length > 1 ? minBy(tours, (t) => t.days) : null;

  const rows: Row[] = [
    {
      label: 'ราคาเริ่มต้น / ท่าน',
      best: cheapest,
      cell: (t) => {
        const p = prices.get(t.id)!;
        return (
          <>
            <Text style={styles.big}>{formatBaht(p)}</Text>
            {p < t.price && <Text style={styles.strike}>{formatBaht(t.price)}</Text>}
            <Text style={styles.small}>เด็ก {formatBaht(t.childPrice)}</Text>
          </>
        );
      },
    },
    {
      label: 'ระยะเวลา',
      best: shortest && tours.some((t) => t.days !== tours[0].days) ? shortest : null,
      cell: (t) => <Text style={styles.value}>{formatDuration(t.days, t.nights)}</Text>,
    },
    {
      label: 'คะแนนรีวิว',
      best: topRated,
      cell: (t) =>
        t.reviews > 0 ? (
          <View style={styles.line}>
            <Icon name="star" size={14} color={C.marigoldDot} filled />
            <Text style={styles.value}>
              {t.rating.toFixed(1)} <Text style={styles.small}>({t.reviews} รีวิว)</Text>
            </Text>
          </View>
        ) : (
          <Text style={styles.small}>ยังไม่มีรีวิว</Text>
        ),
    },
    {
      label: 'ดีลไฟไหม้',
      cell: (t) => {
        const d = bestDeal(t);
        return d ? (
          <Text style={styles.value}>
            🔥 ลด {d.pct}% <Text style={styles.small}>รอบ {formatShortThaiDate(d.departure)}</Text>
          </Text>
        ) : (
          <Text style={styles.small}>-</Text>
        );
      },
    },
    {
      label: 'รอบที่เปิดจอง',
      cell: (t) => {
        const open = openDepartures(t, today);
        if (open.length === 0) return <Text style={styles.small}>ยังไม่มีรอบให้จอง</Text>;
        const left = t.seatsLeft?.[open[0]];
        return (
          <>
            <Text style={styles.value}>{open.length} รอบ</Text>
            <Text style={styles.small}>
              ถัดไป {formatShortThaiDate(open[0])}
              {left !== undefined ? ` · เหลือ ${left} ที่` : ''}
            </Text>
          </>
        );
      },
    },
    {
      label: 'นโยบายยกเลิก',
      cell: (t) => {
        const p = t.agency ? policies[t.agency.id] : undefined;
        return <Text style={styles.value}>{p ? POLICY_LABEL[p] : '-'}</Text>;
      },
    },
    {
      label: 'จองได้ต่อครั้ง',
      cell: (t) => <Text style={styles.value}>สูงสุด {t.maxPerBooking} ท่าน</Text>,
    },
    {
      label: 'ที่เที่ยว',
      cell: (t) => (
        <>
          <Text style={styles.value}>{t.location}</Text>
          <Text style={styles.small}>
            {t.category} · ใกล้สนามบิน {t.airport.code}
          </Text>
        </>
      ),
    },
    {
      label: 'เอเจนซี',
      cell: (t) => <Text style={styles.value}>{t.agency?.name ?? 'TourDee'}</Text>,
    },
    {
      label: 'ไฮไลต์',
      cell: (t) => (
        <View style={styles.bullets}>
          {t.highlights.slice(0, 4).map((h) => (
            <Text key={h} style={styles.small}>
              • {h}
            </Text>
          ))}
        </View>
      ),
    },
  ];

  const n = Math.max(tours.length, 1);
  const colW = Math.max(150, Math.floor((Math.min(width, MaxContentWidth) - 40 - (n - 1) * 10) / n));

  return (
    <View style={styles.screen} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="กลับ" onPress={() => router.back()} style={styles.circleBtn}>
            <Icon name="back" size={20} color={C.text} strokeWidth={2.2} />
          </Pressable>
          <View style={styles.flex}>
            <Text style={styles.h1} accessibilityRole="header">
              เปรียบเทียบทัวร์
            </Text>
            <Text style={styles.small}>
              เลือกได้สูงสุด {MAX_COMPARE} ทัวร์ · ตอนนี้ {tours.length} ทัวร์
            </Text>
          </View>
          {tours.length > 0 && (
            <Pressable accessibilityRole="button" onPress={compare.clear} style={styles.textBtn}>
              <Text style={styles.textBtnText}>ล้าง</Text>
            </Pressable>
          )}
        </View>

        {tours.length < 2 && (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {tours.length === 0 ? 'ยังไม่ได้เลือกทัวร์' : 'เลือกอีกอย่างน้อย 1 ทัวร์'}
            </Text>
            <Text style={styles.small}>เปิดหน้าทัวร์ที่สนใจ แล้วกด “เปรียบเทียบ” ทัวร์จะมาอยู่ในตารางนี้</Text>
            <PrimaryButton title="เลือกทัวร์" variant="ink" arrow onPress={() => router.navigate('/explore')} />
          </View>
        )}

        {tours.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tableWrap}>
            <View style={styles.table}>
              <View style={styles.cells}>
                {tours.map((t) => (
                  <View key={t.id} style={[styles.headCell, { width: colW }]}>
                    <Scene scene={t.scene} image={t.image} style={styles.thumb} />
                    <Text style={styles.title} numberOfLines={2}>
                      {t.title}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`เอา ${t.title} ออกจากการเปรียบเทียบ`}
                      onPress={() => compare.remove(t.id)}
                      style={styles.removeBtn}>
                      <Icon name="close" size={12} color={C.text} strokeWidth={2.4} />
                      <Text style={styles.removeText}>เอาออก</Text>
                    </Pressable>
                  </View>
                ))}
              </View>

              {rows.map((row) => (
                <View key={row.label} style={styles.row}>
                  <Text style={styles.rowLabel}>{row.label}</Text>
                  <View style={styles.cells}>
                    {tours.map((t) => {
                      const best = row.best === t.id;
                      return (
                        <View key={t.id} style={[styles.cell, best && styles.cellBest, { width: colW }]}>
                          {best && (
                            <View style={styles.bestTag}>
                              <Text style={styles.bestText}>
                                {row.label.startsWith('ราคา') ? 'ถูกสุด' : row.label === 'คะแนนรีวิว' ? 'คะแนนสูงสุด' : 'สั้นสุด'}
                              </Text>
                            </View>
                          )}
                          {row.cell(t)}
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}

              <View style={styles.cells}>
                {tours.map((t) => (
                  <View key={t.id} style={[styles.actions, { width: colW }]}>
                    <PrimaryButton
                      title="จอง"
                      variant="marigold"
                      height={44}
                      onPress={() => router.push({ pathname: '/book/[id]', params: { id: t.id } })}
                    />
                    <PrimaryButton
                      title="ดูทัวร์"
                      variant="ink"
                      height={44}
                      onPress={() => router.push({ pathname: '/tour/[id]', params: { id: t.id } })}
                    />
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>
        )}
      </ScrollView>
    </View>
  );
}

function minBy<T extends { id: string }>(list: T[], key: (t: T) => number): string | null {
  let best: T | null = null;
  let tie = false;
  for (const t of list) {
    if (!best || key(t) < key(best)) {
      best = t;
      tie = false;
    } else if (key(t) === key(best)) tie = true;
  }
  // เท่ากันหมด ไม่ต้องติดป้าย
  return best && !tie ? best.id : null;
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: 20, gap: 18 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    flex: { flex: 1, minWidth: 0 },
    circleBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    h1: { fontFamily: Font.display, fontSize: 22, lineHeight: 32, color: C.text },
    textBtn: { height: 44, paddingHorizontal: 8, justifyContent: 'center' },
    textBtnText: { fontFamily: Font.semi, fontSize: 14, color: C.text, textDecorationLine: 'underline' },
    empty: { alignItems: 'center', gap: 10, paddingVertical: 32 },
    emptyTitle: { fontFamily: Font.semi, fontSize: 16, color: C.text },
    tableWrap: { paddingRight: 20 },
    table: { gap: 14 },
    cells: { flexDirection: 'row', gap: 10 },
    headCell: { gap: 8 },
    thumb: { width: '100%', height: 96, borderRadius: 18, overflow: 'hidden' },
    title: { fontFamily: Font.semi, fontSize: 14, lineHeight: 20, color: C.text, minHeight: 40 },
    removeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 4,
      height: 32,
      paddingHorizontal: 10,
      borderRadius: 16,
      backgroundColor: C.surface,
    },
    removeText: { fontFamily: Font.medium, fontSize: 12, color: C.text },
    row: { gap: 6 },
    rowLabel: { fontFamily: Font.semi, fontSize: 13, color: C.muted },
    cell: {
      borderRadius: 16,
      backgroundColor: C.surface,
      padding: 12,
      gap: 2,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    cellBest: { borderColor: C.text },
    bestTag: {
      alignSelf: 'flex-start',
      height: 20,
      paddingHorizontal: 8,
      borderRadius: 10,
      backgroundColor: C.marigold,
      justifyContent: 'center',
      marginBottom: 4,
    },
    bestText: { fontFamily: Font.bold, fontSize: 11, color: C.onMarigold },
    big: { fontFamily: Font.display, fontSize: 20, lineHeight: 28, color: C.text },
    value: { fontFamily: Font.medium, fontSize: 14, lineHeight: 20, color: C.text },
    small: { fontFamily: Font.regular, fontSize: 12, lineHeight: 18, color: C.muted },
    strike: { fontFamily: Font.regular, fontSize: 12, color: C.muted, textDecorationLine: 'line-through' },
    line: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    bullets: { gap: 2 },
    actions: { gap: 8 },
  }),
);
