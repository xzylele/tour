import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Font } from '@/constants/theme';
import { makeStyles, useAppTheme } from '@/theme/theme-provider';

// กราฟแบบ View ล้วน (ไม่ใช้ไลบรารีกราฟ) สำหรับหน้ารายงานยอดขาย
// สีชุด categorical ผ่าน validate_palette แล้วทั้งโหมดสว่าง (#FFFFFF) และมืด (#161C1C)
// สีส้มโหมดสว่างคอนทราสต์ต่ำกว่า 3:1 จึงต้องมีตาราง (ปุ่ม "ดูเป็นตาราง") และค่าตัวเลขเป็นข้อความเสมอ
const SERIES = {
  light: ['#257de0', '#f47230'],
  dark: ['#338ced', '#e76624'],
} as const;

export function useSeriesColors() {
  const { scheme } = useAppTheme();
  return SERIES[scheme];
}

export type StackedDatum = { key: string; label: string; values: [number, number]; detail?: string };

/**
 * กราฟแท่งซ้อน 2 ชุด (เช่น ส่วนของเอเจนซี + คอมมิชชัน = รายได้สุทธิ)
 * แตะ/ชี้แท่งเพื่อดูตัวเลข แกน y มีเส้นอ้างอิง 3 เส้นแบบจาง
 */
export function StackedBarChart(props: {
  data: StackedDatum[];
  seriesNames: [string, string];
  format: (n: number) => string;
  height?: number;
}) {
  const styles = useStyles();
  const colors = useSeriesColors();
  const [active, setActive] = useState<string | null>(null);
  const height = props.height ?? 160;
  const max = Math.max(1, ...props.data.map((d) => d.values[0] + d.values[1]));
  const nice = niceMax(max);
  const sel = props.data.find((d) => d.key === active) ?? null;
  // ป้ายแกน x: แสดงแค่ต้น กลาง ท้าย กันตัวหนังสือชนกัน
  const labelAt = new Set([0, Math.floor((props.data.length - 1) / 2), props.data.length - 1]);

  return (
    <View style={styles.chart}>
      <View style={styles.legend}>
        {props.seriesNames.map((name, i) => (
          <View key={name} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: colors[i] }]} />
            <Text style={styles.legendText}>{name}</Text>
          </View>
        ))}
      </View>

      <View style={styles.tooltip} accessibilityLiveRegion="polite">
        {sel ? (
          <>
            <Text style={styles.tipTitle}>
              {sel.label} · {props.format(sel.values[0] + sel.values[1])}
            </Text>
            <Text style={styles.tipText}>
              {props.seriesNames[0]} {props.format(sel.values[0])} · {props.seriesNames[1]} {props.format(sel.values[1])}
              {sel.detail ? ` · ${sel.detail}` : ''}
            </Text>
          </>
        ) : (
          <Text style={styles.tipText}>แตะแท่งกราฟเพื่อดูตัวเลข</Text>
        )}
      </View>

      <View style={[styles.plot, { height }]}>
        {[1, 0.5].map((f) => (
          <View key={f} style={[styles.grid, { bottom: height * f }]} pointerEvents="none">
            <Text style={styles.gridLabel}>{props.format(nice * f)}</Text>
          </View>
        ))}
        <View style={styles.bars}>
          {props.data.map((d) => {
            const total = d.values[0] + d.values[1];
            const on = active === d.key;
            const dim = active !== null && !on;
            return (
              <Pressable
                key={d.key}
                accessibilityRole="button"
                accessibilityLabel={`${d.label} ${props.format(total)}`}
                onPress={() => setActive(on ? null : d.key)}
                onHoverIn={() => setActive(d.key)}
                style={styles.slot}>
                <View style={[styles.stack, { height: (total / nice) * height, opacity: dim ? 0.45 : 1 }]}>
                  {d.values[1] > 0 && (
                    <View style={[styles.segTop, { flex: d.values[1], backgroundColor: colors[1] }]} />
                  )}
                  {d.values[0] > 0 && (
                    <View
                      style={[
                        d.values[1] > 0 ? styles.segBottom : styles.segTop,
                        { flex: d.values[0], backgroundColor: colors[0] },
                      ]}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={styles.axis}>
        {props.data.map((d, i) => (
          <Text key={d.key} style={styles.axisLabel} numberOfLines={1}>
            {labelAt.has(i) ? d.label : ''}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** แถบแนวนอนเรียงจากมากไปน้อย (ทัวร์ขายดี, แยกตามเอเจนซี) สีเดียว ตัวเลขเป็นข้อความ */
export function HBarList(props: { rows: { key: string; label: string; value: number; note?: string }[]; format: (n: number) => string }) {
  const styles = useStyles();
  const [c] = useSeriesColors();
  const max = Math.max(1, ...props.rows.map((r) => r.value));
  return (
    <View style={styles.hlist}>
      {props.rows.map((r) => (
        <View key={r.key} style={styles.hrow} accessible accessibilityLabel={`${r.label} ${props.format(r.value)}`}>
          <View style={styles.hhead}>
            <Text style={styles.hlabel} numberOfLines={1}>
              {r.label}
            </Text>
            <Text style={styles.hvalue}>{props.format(r.value)}</Text>
          </View>
          <View style={styles.htrack}>
            <View style={[styles.hbar, { width: `${Math.max(1, (r.value / max) * 100)}%`, backgroundColor: c }]} />
          </View>
          {r.note ? <Text style={styles.hnote}>{r.note}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** ตัวเลขสรุป 1 ค่า (ไม่ใช่กราฟ) meter = 0..1 แสดงแถบสัดส่วนใต้ตัวเลข */
export function StatTile(props: { label: string; value: string; sub?: string; meter?: number; wide?: boolean }) {
  const styles = useStyles();
  const [c] = useSeriesColors();
  return (
    <View style={[styles.tile, props.wide && styles.tileWide]}>
      <Text style={styles.tileLabel}>{props.label}</Text>
      <Text style={[styles.tileValue, props.wide && styles.tileValueWide]} numberOfLines={1} adjustsFontSizeToFit>
        {props.value}
      </Text>
      {props.meter !== undefined && (
        <View style={styles.htrack}>
          <View style={[styles.hbar, { width: `${Math.min(100, Math.max(0, props.meter * 100))}%`, backgroundColor: c }]} />
        </View>
      )}
      {props.sub ? <Text style={styles.tileSub}>{props.sub}</Text> : null}
    </View>
  );
}

/** ปัดค่าสูงสุดของแกนให้เป็นเลขกลม ๆ (1, 2, 2.5, 5 × 10^n) */
function niceMax(n: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(n)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= n) return m * p;
  return 10 * p;
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    chart: { gap: 8 },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    swatch: { width: 10, height: 10, borderRadius: 3 },
    legendText: { fontFamily: Font.medium, fontSize: 12, color: C.muted },
    tooltip: { minHeight: 44, justifyContent: 'center', borderRadius: 12, backgroundColor: C.surfaceMuted, paddingHorizontal: 12, paddingVertical: 6 },
    tipTitle: { fontFamily: Font.semi, fontSize: 13, color: C.text },
    tipText: { fontFamily: Font.regular, fontSize: 12, lineHeight: 18, color: C.muted },
    plot: { position: 'relative', marginTop: 4 },
    grid: { position: 'absolute', left: 0, right: 0, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.track },
    gridLabel: { position: 'absolute', right: 0, top: 2, fontFamily: Font.regular, fontSize: 10, color: C.muted },
    // เว้นขวาไว้ให้ป้ายตัวเลขแกน y ไม่ทับแท่ง
    bars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 1, borderBottomColor: C.track, paddingRight: 40 },
    slot: { flex: 1, height: '100%', justifyContent: 'flex-end', paddingHorizontal: 1 },
    stack: { width: '100%', maxWidth: 28, alignSelf: 'center', gap: 2 },
    segTop: { borderTopLeftRadius: 4, borderTopRightRadius: 4, minHeight: 1 },
    segBottom: { minHeight: 1 },
    axis: { flexDirection: 'row', paddingRight: 40 },
    axisLabel: { flex: 1, fontFamily: Font.regular, fontSize: 10, color: C.muted, textAlign: 'center', overflow: 'visible' },
    hlist: { gap: 12 },
    hrow: { gap: 4 },
    hhead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    hlabel: { flex: 1, fontFamily: Font.medium, fontSize: 13, color: C.text },
    hvalue: { fontFamily: Font.semi, fontSize: 13, color: C.text },
    htrack: { height: 8, borderRadius: 4, backgroundColor: C.surfaceMuted, overflow: 'hidden' },
    hbar: { height: '100%', borderRadius: 4 },
    hnote: { fontFamily: Font.regular, fontSize: 12, color: C.muted },
    tile: { flexGrow: 1, flexBasis: '45%', borderRadius: 18, backgroundColor: C.surface, padding: 12, gap: 4 },
    tileWide: { flexBasis: '100%' },
    tileLabel: { fontFamily: Font.medium, fontSize: 12, color: C.muted },
    tileValue: { fontFamily: Font.display, fontSize: 20, lineHeight: 28, color: C.text },
    tileValueWide: { fontSize: 30, lineHeight: 40 },
    tileSub: { fontFamily: Font.regular, fontSize: 12, lineHeight: 18, color: C.muted },
  }),
);
