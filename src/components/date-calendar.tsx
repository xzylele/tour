import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Font } from '@/constants/theme';
import { makeStyles } from '@/theme/theme-provider';

const MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];
const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/**
 * ปฏิทินเลือกวัน (ไม่ใช้ native module) เลือกได้หลายวัน
 * วันที่เป็นสตริง YYYY-MM-DD (ค.ศ.) แสดงผลเป็น พ.ศ.
 */
export function DateCalendar(props: {
  /** วันที่เลือกได้วันแรก (รวมวันนั้น) */
  minDate: string;
  selected: string[];
  onToggle: (date: string) => void;
  /** วันที่มีอยู่แล้ว (เลือกซ้ำไม่ได้) */
  taken?: string[];
}) {
  const styles = useStyles();
  const [view, setView] = useState(() => {
    const first = props.selected[0] ?? props.minDate;
    return { y: Number(first.slice(0, 4)), m: Number(first.slice(5, 7)) - 1 };
  });

  const minMonth = Number(props.minDate.slice(0, 4)) * 12 + Number(props.minDate.slice(5, 7)) - 1;
  const canPrev = view.y * 12 + view.m > minMonth;
  const shift = (delta: number) =>
    setView((v) => {
      const k = v.y * 12 + v.m + delta;
      return { y: Math.floor(k / 12), m: k % 12 };
    });

  const startDow = new Date(view.y, view.m, 1).getDay();
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: startDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <NavBtn label="‹" a11y="เดือนก่อน" disabled={!canPrev} onPress={() => shift(-1)} />
        <Text style={styles.month} accessibilityRole="header">
          {MONTHS[view.m]} {view.y + 543}
        </Text>
        <NavBtn label="›" a11y="เดือนถัดไป" onPress={() => shift(1)} />
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map((d, i) => {
          if (d === null) return <View key={`e${i}`} style={styles.cell} />;
          const date = iso(view.y, view.m, d);
          const taken = props.taken?.includes(date) ?? false;
          const disabled = date < props.minDate || taken;
          const on = props.selected.includes(date);
          return (
            <Pressable
              key={date}
              accessibilityRole="button"
              accessibilityLabel={`${d} ${MONTHS[view.m]} ${view.y + 543}${taken ? ' มีรอบแล้ว' : ''}`}
              accessibilityState={{ selected: on, disabled }}
              disabled={disabled}
              onPress={() => props.onToggle(date)}
              style={styles.cell}>
              <View style={[styles.day, on && styles.dayOn, taken && styles.dayTaken]}>
                <Text style={[styles.dayText, disabled && styles.dayDisabled, on && styles.dayTextOn]}>{d}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function NavBtn(props: { label: string; a11y: string; disabled?: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.a11y}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[styles.nav, props.disabled && styles.navDisabled]}>
      <Text style={styles.navText}>{props.label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    box: { borderRadius: 18, backgroundColor: C.surfaceMuted, padding: 10, gap: 6, maxWidth: 380 },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    month: { fontFamily: Font.semi, fontSize: 15, color: C.text },
    nav: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
    navDisabled: { opacity: 0.35 },
    navText: { fontFamily: Font.semi, fontSize: 22, lineHeight: 26, color: C.text },
    week: { flexDirection: 'row' },
    weekday: { flex: 1, textAlign: 'center', fontFamily: Font.medium, fontSize: 12, color: C.muted },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { width: `${100 / 7}%`, aspectRatio: 1, padding: 2 },
    day: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
    dayOn: { backgroundColor: C.marigold },
    dayTaken: { borderWidth: 1.5, borderColor: C.muted, borderStyle: 'dashed' },
    dayText: { fontFamily: Font.medium, fontSize: 14, color: C.text },
    dayTextOn: { fontFamily: Font.bold, color: C.onMarigold },
    dayDisabled: { color: C.placeholder },
  }),
);
