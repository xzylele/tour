import { StyleSheet, Text, View } from 'react-native';

import { Font } from '@/constants/theme';
import { makeStyles } from '@/theme/theme-provider';

const STEPS = ['กรอกข้อมูล', 'ชำระเงิน', 'รับตั๋ว'] as const;

/** แถบบอกขั้นตอนการจอง 3 ขั้น (current เริ่มที่ 0) */
export function StepBar({ current }: { current: 0 | 1 | 2 }) {
  const styles = useStyles();
  return (
    <View style={styles.row} accessibilityLabel={`ขั้นที่ ${current + 1} จาก 3: ${STEPS[current]}`}>
      {STEPS.map((label, i) => (
        <View key={label} style={styles.step}>
          <View style={[styles.line, i <= current && styles.lineOn]} />
          <Text style={[styles.label, i === current && styles.labelOn, i < current && styles.labelDone]} numberOfLines={1}>
            {i + 1} {label}
            {i < current ? ' ✓' : ''}
          </Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 6 },
    step: { flex: 1, gap: 6 },
    line: { height: 4, borderRadius: 2, backgroundColor: C.track },
    lineOn: { backgroundColor: C.text },
    label: { fontFamily: Font.regular, fontSize: 12, color: C.muted },
    labelOn: { fontFamily: Font.semi, color: C.text },
    labelDone: { color: C.body },
  }),
);
