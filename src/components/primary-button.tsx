import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';

import { Icon } from '@/components/icon';
import { Font, Radius, type Palette } from '@/constants/theme';
import { useColors } from '@/theme/theme-provider';

/** primary = ปุ่มหลักของหน้า: แดงชาด (ใช้ปุ่มเดียวต่อหน้า) */
type Variant = 'primary' | 'marigold' | 'ink' | 'muted';

type Props = Omit<PressableProps, 'children' | 'style'> & {
  title: string;
  variant?: Variant;
  /** แสดงวงกลมลูกศรท้ายปุ่ม แบบในดีไซน์ */
  arrow?: boolean;
  height?: number;
  left?: ReactNode;
};

const colorsFor = (C: Palette): Record<Variant, { bg: string; fg: string; arrowBg: string; arrowFg: string }> => ({
  primary: { bg: C.action, fg: C.onAction, arrowBg: C.onAction, arrowFg: C.action },
  marigold: { bg: C.marigold, fg: C.onMarigold, arrowBg: C.onMarigold, arrowFg: C.marigold },
  ink: { bg: C.elevated, fg: C.onElevated, arrowBg: C.marigold, arrowFg: C.onMarigold },
  muted: { bg: C.surfaceMuted, fg: C.text, arrowBg: C.accentBtnBg, arrowFg: C.accentBtnFg },
});

export function PrimaryButton({
  title,
  variant = 'primary',
  arrow = false,
  height = 52,
  disabled,
  left,
  ...rest
}: Props) {
  const c = colorsFor(useColors())[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: c.bg, height, borderRadius: Radius.button },
        arrow && styles.withArrow,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
      {...rest}>
      {left}
      <Text style={[styles.label, { color: c.fg }]} numberOfLines={1}>
        {title}
      </Text>
      {arrow && (
        <View style={[styles.arrow, { backgroundColor: c.arrowBg }]}>
          <Icon name="arrowRight" size={16} color={c.arrowFg} strokeWidth={2.6} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  withArrow: {
    paddingRight: 7,
    paddingLeft: 22,
  },
  label: {
    fontFamily: Font.displaySemi,
    fontSize: 16,
  },
  arrow: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  disabled: {
    opacity: 0.4,
  },
});
