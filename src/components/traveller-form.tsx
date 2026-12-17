import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Font } from '@/constants/theme';
import {
  CHILD_MAX_AGE,
  EMPTY_DRAFT,
  draftError,
  type TravellerDraft,
  type TravellerKind,
} from '@/lib/travellers';
import { makeStyles, useAppTheme, useColors } from '@/theme/theme-provider';

type Slot = { key: string; kind: TravellerKind; n: number };

/**
 * ฟอร์มผู้เดินทางรายคน (ใช้ทั้งหน้าจองและหน้าแก้ข้อมูลในตั๋ว)
 * firstNameFallback: ชื่อที่ใช้แทนถ้าผู้ใหญ่คนที่ 1 ว่าง (เช่น ชื่อผู้ติดต่อ) แสดงเป็น placeholder
 */
export function TravellerForm(props: {
  slots: Slot[];
  drafts: Record<string, TravellerDraft>;
  onChange: (key: string, draft: TravellerDraft) => void;
  showErrors: boolean;
  firstNameFallback?: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.list}>
      {props.slots.map((s, i) => {
        const d = props.drafts[s.key] ?? EMPTY_DRAFT;
        const fallback = i === 0 && props.firstNameFallback?.trim() ? props.firstNameFallback.trim() : undefined;
        const effective = fallback && !d.name.trim() ? { ...d, name: fallback } : d;
        const err = props.showErrors ? draftError(s.kind, effective) : null;
        const label = `${s.kind === 'adult' ? 'ผู้ใหญ่' : 'เด็ก'} ${s.n}`;
        return (
          <View key={s.key} style={styles.card}>
            <Text style={styles.title}>
              ผู้เดินทาง {i + 1} · {label}
            </Text>
            <Input
              label="ชื่อ"
              value={d.name}
              onChangeText={(v) => props.onChange(s.key, { ...d, name: v })}
              placeholder={fallback ? `${fallback} (ผู้ติดต่อ)` : 'ชื่อ-นามสกุล ตามบัตร'}
              error={err?.name}
              a11y={`ชื่อ-นามสกุล ${label}`}
              maxLength={80}
              name
            />
            <View style={styles.row}>
              <View style={styles.ageCol}>
                <Input
                  label="อายุ"
                  value={d.age}
                  onChangeText={(v) => props.onChange(s.key, { ...d, age: v.replace(/\D/g, '').slice(0, 3) })}
                  placeholder={s.kind === 'child' ? `0-${CHILD_MAX_AGE}` : 'ไม่บังคับ'}
                  error={err?.age}
                  a11y={`อายุ ${label}${s.kind === 'adult' ? ' (ไม่บังคับ)' : ''}`}
                  maxLength={3}
                  numeric
                />
              </View>
              <View style={styles.dietCol}>
                <Input
                  label="อาหาร"
                  value={d.dietary}
                  onChangeText={(v) => props.onChange(s.key, { ...d, dietary: v })}
                  placeholder="เช่น มังสวิรัติ แพ้กุ้ง"
                  a11y={`อาหารหรือแพ้อาหาร ${label} (ไม่บังคับ)`}
                  maxLength={120}
                />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Input(props: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  error?: string;
  a11y: string;
  maxLength: number;
  numeric?: boolean;
  name?: boolean;
}) {
  const styles = useStyles();
  const C = useColors();
  const { scheme } = useAppTheme();
  return (
    <View style={styles.fieldWrap}>
      <View style={[styles.field, props.error ? styles.fieldError : null]}>
        <Text style={styles.fieldLabel}>{props.label}</Text>
        <TextInput
          value={props.value}
          onChangeText={props.onChangeText}
          placeholder={props.placeholder}
          placeholderTextColor={C.placeholder}
          keyboardAppearance={scheme}
          accessibilityLabel={props.a11y}
          keyboardType={props.numeric ? 'number-pad' : 'default'}
          autoComplete={props.name ? 'name' : 'off'}
          maxLength={props.maxLength}
          style={styles.fieldInput}
        />
      </View>
      {props.error ? <Text style={styles.error}>{props.error}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    list: { gap: 10 },
    card: { gap: 8, padding: 12, borderRadius: 24, backgroundColor: C.surfaceMuted },
    title: { fontFamily: Font.semi, fontSize: 14, color: C.text, paddingHorizontal: 6 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    ageCol: { flexGrow: 1, flexBasis: 110 },
    dietCol: { flexGrow: 3, flexBasis: 200 },
    fieldWrap: { gap: 4 },
    field: {
      height: 52,
      borderRadius: 18,
      backgroundColor: C.surface,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    fieldError: { borderColor: C.danger },
    fieldLabel: { fontFamily: Font.semi, fontSize: 13, color: C.muted },
    fieldInput: { flex: 1, minWidth: 0, height: '100%', fontFamily: Font.regular, fontSize: 16, color: C.text },
    error: { fontFamily: Font.medium, fontSize: 13, color: C.danger, paddingLeft: 16 },
  }),
);
