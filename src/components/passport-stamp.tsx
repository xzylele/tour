import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Font } from '@/constants/theme';
import { formatShortThaiDate } from '@/lib/format';
import { STAMP_STYLE, type Stamp } from '@/lib/passport';
import { useAppTheme } from '@/theme/theme-provider';

// เอียงต่างกันเล็กน้อยเหมือนปั๊มด้วยมือ (คงที่ต่อการจอง ไม่สุ่มใหม่ทุกครั้งที่วาด)
const TILTS = [-9, 6, -4, 10, -12, 3];
const tiltOf = (id: string) => TILTS[[...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % TILTS.length];

/** แสตมป์วงกลม 1 ดวง onDark = อยู่บนพื้นเข้มเสมอ (การ์ดพาสปอร์ต) */
export function PassportStamp({ stamp, size = 96, onDark = false }: { stamp: Stamp; size?: number; onDark?: boolean }) {
  const { scheme } = useAppTheme();
  const look = STAMP_STYLE[stamp.kind];
  const ink = onDark || scheme === 'dark' ? look.dark : look.light;
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View
      accessible
      accessibilityLabel={`แสตมป์ ${stamp.place} ${formatShortThaiDate(stamp.date)}`}
      style={[styles.outer, round, { borderColor: ink, transform: [{ rotate: `${tiltOf(stamp.bookingId)}deg` }] }]}>
      <View style={[styles.inner, { borderColor: ink, borderRadius: size / 2 }]}>
        <Icon name={look.icon} size={size * 0.24} color={ink} strokeWidth={2.2} />
        <Text
          numberOfLines={1}
          style={[styles.place, { color: ink, fontSize: size * 0.135, lineHeight: size * 0.21, maxWidth: size * 0.78 }]}>
          {stamp.place}
        </Text>
        <Text numberOfLines={1} style={[styles.date, { color: ink, fontSize: size * 0.11, lineHeight: size * 0.16 }]}>
          {formatShortThaiDate(stamp.date)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { borderWidth: 2.5, padding: 3 },
  inner: { flex: 1, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  place: { fontFamily: Font.displaySemi, textAlign: 'center' },
  date: { fontFamily: Font.semi },
});
