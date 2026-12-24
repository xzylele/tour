import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/**
 * มุมเว้าเชื่อมป้ายกับพื้นข้าง ๆ ให้ไหลต่อเป็นชิ้นเดียว
 * bottomLeft = สีเต็มที่มุมซ้ายล่าง, topLeft = สีเต็มที่มุมซ้ายบน
 */
export function Corner({
  size,
  color,
  fill,
  style,
}: {
  size: number;
  color: string;
  fill: 'bottomLeft' | 'topLeft';
  style?: StyleProp<ViewStyle>;
}) {
  const s = size;
  const d =
    fill === 'bottomLeft' ? `M0 0V${s}H${s}A${s} ${s} 0 0 1 0 0Z` : `M0 ${s}V0H${s}A${s} ${s} 0 0 0 0 ${s}Z`;
  return (
    <Svg
      width={s}
      height={s}
      viewBox={`0 0 ${s} ${s}`}
      style={[styles.corner, style]}
      pointerEvents="none"
      aria-hidden>
      <Path d={d} fill={color} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  corner: { position: 'absolute' },
});
