// ชิ้นส่วน UI ที่ใช้ซ้ำในหน้าหลังบ้าน (src/app/admin)
import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ADMIN } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { makeStyles, useAppTheme, useColors } from '@/theme/theme-provider';

export const AdminMaxWidth = 880;

/** โครงหน้าหลังบ้าน: หัวข้อ + ปุ่มกลับ + เนื้อหาเลื่อนได้ */
export function AdminScreen(props: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  footer?: ReactNode;
  /** ปุ่มกลับเมื่อไม่มีหน้าก่อนหน้า (ค่าเริ่มต้น = หน้าแรกหลังบ้าน) */
  backTo?: Href;
  children: ReactNode;
}) {
  const styles = useStyles();
  const C = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 120 }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="กลับ"
            onPress={() => (router.canGoBack() ? router.back() : router.replace(props.backTo ?? ADMIN))}
            style={styles.circleBtn}>
            <Icon name="back" size={20} color={C.text} strokeWidth={2.2} />
          </Pressable>
          <View style={styles.flex}>
            <Text style={styles.h1} accessibilityRole="header" numberOfLines={1}>
              {props.title}
            </Text>
            {props.subtitle ? (
              <Text style={styles.muted} numberOfLines={1}>
                {props.subtitle}
              </Text>
            ) : null}
          </View>
          {props.right}
        </View>
        {props.children}
      </ScrollView>
      {props.footer ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>{props.footer}</View>
      ) : null}
    </View>
  );
}

export function Card({ children, title, right }: { children: ReactNode; title?: string; right?: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      {title ? (
        <View style={styles.cardHead}>
          <Text style={styles.h2}>{title}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** ช่องกรอกแบบมีป้ายด้านบน */
export function FormField({
  label,
  hint,
  error,
  multiline,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const styles = useStyles();
  const C = useColors();
  const { scheme } = useAppTheme();
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...input}
        multiline={multiline}
        accessibilityLabel={label}
        placeholderTextColor={C.placeholder}
        keyboardAppearance={scheme}
        style={[styles.input, multiline && styles.inputMulti, error ? styles.inputError : null]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** ปุ่มเลือกแบบชิป (เลือกได้ทีละอัน) */
export function ChipGroup<T extends string>(props: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label?: (v: T) => string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.chips}>
      {props.options.map((o) => {
        const active = o === props.value;
        return (
          <Pressable
            key={o}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => props.onChange(o)}
            style={[styles.chip, active && styles.chipActive]}>
            <Text style={[styles.chipText, active && styles.chipTextActive]}>
              {props.label ? props.label(o) : o}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** ปุ่มเล็กในแถว; danger + confirm = ต้องแตะสองครั้ง (Alert ใช้บนเว็บไม่ได้) */
export function SmallButton(props: {
  title: string;
  onPress: () => void;
  variant?: 'marigold' | 'muted' | 'danger';
  confirm?: string;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const [armed, setArmed] = useState(false);
  const v = props.variant ?? 'muted';
  const press = () => {
    if (props.confirm && !armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 4000);
      return;
    }
    setArmed(false);
    props.onPress();
  };
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={press}
      style={({ pressed }) => [
        styles.small,
        v === 'marigold' && styles.smallMarigold,
        v === 'danger' && styles.smallDanger,
        armed && styles.smallArmed,
        (pressed || props.disabled) && { opacity: props.disabled ? 0.4 : 0.75 },
      ]}>
      <Text
        style={[
          styles.smallText,
          v === 'marigold' && styles.smallTextMarigold,
          v === 'danger' && styles.smallTextDanger,
          armed && styles.smallTextArmed,
        ]}>
        {armed ? props.confirm : props.title}
      </Text>
    </Pressable>
  );
}

export function Banner({ kind, children }: { kind: 'error' | 'ok' | 'warn'; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={[styles.banner, kind === 'error' && styles.bannerError, kind === 'ok' && styles.bannerOk]}>
      <Text
        style={[
          styles.bannerText,
          kind === 'error' && styles.bannerTextError,
          kind === 'ok' && styles.bannerTextOk,
        ]}>
        {children}
      </Text>
    </View>
  );
}

/** label = ข้อความแทนชื่อสถานะ (ใช้สีตามสถานะเดิม) */
export function StatusPill({ status, label: custom }: { status: 'pending' | 'paid' | 'cancelled'; label?: string }) {
  const styles = useStyles();
  const label = custom ?? (status === 'pending' ? 'รอชำระ' : status === 'paid' ? 'ชำระแล้ว' : 'ยกเลิก');
  const bg = status === 'pending' ? styles.bannerWarnBg : status === 'paid' ? styles.bannerOk : styles.bannerError;
  const fg =
    status === 'pending' ? styles.bannerText : status === 'paid' ? styles.bannerTextOk : styles.bannerTextError;
  return (
    <View style={[styles.pill, bg]}>
      <Text style={[styles.pillText, fg]}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    content: {
      width: '100%',
      maxWidth: AdminMaxWidth,
      alignSelf: 'center',
      paddingHorizontal: 20,
      gap: 16,
    },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingTop: 12,
      paddingHorizontal: 20,
      backgroundColor: C.bg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.track,
    },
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
    h2: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 25, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    card: { borderRadius: 24, backgroundColor: C.surface, padding: 16, gap: 12 },
    cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    fieldWrap: { gap: 6, flexGrow: 1, flexBasis: 160 },
    label: { fontFamily: Font.semi, fontSize: 13, color: C.muted },
    input: {
      minHeight: 48,
      borderRadius: 16,
      backgroundColor: C.surfaceMuted,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontFamily: Font.regular,
      fontSize: 15,
      color: C.text,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    inputMulti: { minHeight: 96, textAlignVertical: 'top' },
    inputError: { borderColor: C.danger },
    hint: { fontFamily: Font.regular, fontSize: 12, color: C.muted },
    error: { fontFamily: Font.medium, fontSize: 12, color: C.danger },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: 20,
      backgroundColor: C.surfaceMuted,
      justifyContent: 'center',
    },
    chipActive: { backgroundColor: C.selectedBg },
    chipText: { fontFamily: Font.medium, fontSize: 14, color: C.text },
    chipTextActive: { fontFamily: Font.semi, color: C.selectedFg },
    small: {
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: 20,
      backgroundColor: C.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    smallMarigold: { backgroundColor: C.marigold },
    smallDanger: { backgroundColor: C.cancelBg },
    smallArmed: { backgroundColor: C.danger },
    smallText: { fontFamily: Font.semi, fontSize: 13, color: C.text },
    smallTextMarigold: { color: C.onMarigold },
    smallTextDanger: { color: C.cancelFg },
    smallTextArmed: { color: '#FFFFFF' },
    banner: { borderRadius: 16, padding: 12, backgroundColor: C.warningBg },
    bannerWarnBg: { backgroundColor: C.warningBg },
    pill: { height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center' },
    pillText: { fontFamily: Font.bold, fontSize: 12 },
    bannerError: { backgroundColor: C.cancelBg },
    bannerOk: { backgroundColor: C.successBg },
    bannerText: { fontFamily: Font.medium, fontSize: 14, lineHeight: 21, color: C.warningFg },
    bannerTextError: { color: C.cancelFg },
    bannerTextOk: { color: C.successFg },
  }),
);
