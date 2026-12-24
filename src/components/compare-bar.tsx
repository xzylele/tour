import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Font } from '@/constants/theme';
import { MAX_COMPARE, useCompare } from '@/store/compare';
import { makeStyles, useColors } from '@/theme/theme-provider';

/** แถบลอย "เปรียบเทียบ (n)" แสดงเมื่อเลือกทัวร์ไว้อย่างน้อย 1 ทัวร์ */
export function CompareBar({ bottom }: { bottom: number }) {
  const styles = useStyles();
  const C = useColors();
  const { ids, clear } = useCompare();
  if (ids.length === 0) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`เปรียบเทียบ ${ids.length} ทัวร์`}
          onPress={() => router.push('/compare')}
          style={styles.main}>
          <Text style={styles.text}>
            เปรียบเทียบ {ids.length}/{MAX_COMPARE} ทัวร์
          </Text>
          <Icon name="arrowRight" size={16} color={C.onMarigold} strokeWidth={2.4} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="ล้างรายการเปรียบเทียบ" onPress={clear} style={styles.close}>
          <Icon name="close" size={14} color={C.onMarigold} strokeWidth={2.4} />
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      height: 44,
      borderRadius: 22,
      backgroundColor: C.marigold,
      paddingLeft: 16,
      paddingRight: 4,
      gap: 4,
      boxShadow: '0 4px 14px rgba(0,0,0,0.22)',
    },
    main: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44 },
    text: { fontFamily: Font.semi, fontSize: 14, color: C.onMarigold },
    close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  }),
);
