import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { HOME } from '@/constants/routes';
import { Font, MaxContentWidth } from '@/constants/theme';
import { useAuth } from '@/store/auth';
import { makeStyles, useAppTheme, useColors } from '@/theme/theme-provider';

type Mode = 'signin' | 'signup';

export default function LoginScreen() {
  const styles = useStyles();
  const C = useColors();
  const { scheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { configured, signIn, signUp } = useAuth();

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const close = () => (router.canGoBack() ? router.back() : router.replace(HOME));

  const submit = async () => {
    setError(null);
    setInfo(null);
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setError('กรุณากรอกอีเมลให้ถูกต้อง');
    if (password.length < 6) return setError('รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร');

    setBusy(true);
    const result = mode === 'signin' ? await signIn(e, password) : await signUp(e, password);
    setBusy(false);

    if (result.error) return setError(result.error);
    if (result.needsConfirm) {
      setMode('signin');
      setPassword('');
      return setInfo(`ส่งลิงก์ยืนยันไปที่ ${e} แล้ว กดลิงก์ในอีเมล แล้วกลับมาเข้าสู่ระบบ`);
    }
    close();
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" accessibilityLabel="ปิด" onPress={close} style={styles.circleBtn}>
          <Icon name="close" size={20} color={C.text} strokeWidth={2.2} />
        </Pressable>

        <View style={styles.badge}>
          <Icon name="compass" size={28} color={C.onMarigold} strokeWidth={2} />
        </View>
        <Text style={styles.h1} accessibilityRole="header">
          {mode === 'signin' ? 'ยินดีต้อนรับกลับ' : 'สร้างบัญชีใหม่'}
        </Text>
        <Text style={styles.muted}>เข้าสู่ระบบเพื่อจองทัวร์ และดูทริปของคุณได้ทุกเครื่อง</Text>

        {!configured && (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              ยังไม่ได้ตั้งค่า Supabase: ใส่ EXPO_PUBLIC_SUPABASE_KEY ในไฟล์ .env.local แล้วรัน npx expo start ใหม่
            </Text>
          </View>
        )}

        <View style={styles.segment} accessibilityRole="tablist">
          {(['signin', 'signup'] as const).map((m) => {
            const active = m === mode;
            return (
              <Pressable
                key={m}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setMode(m);
                  setError(null);
                }}
                style={[styles.segBtn, active && styles.segBtnActive]}>
                <Text style={[styles.segText, active && styles.segTextActive]}>
                  {m === 'signin' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>อีเมล</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={C.placeholder}
            accessibilityLabel="อีเมล"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            keyboardAppearance={scheme}
            style={styles.input}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>รหัสผ่าน</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="อย่างน้อย 6 ตัวอักษร"
            placeholderTextColor={C.placeholder}
            accessibilityLabel="รหัสผ่าน"
            secureTextEntry
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            textContentType={mode === 'signin' ? 'password' : 'newPassword'}
            keyboardAppearance={scheme}
            onSubmitEditing={submit}
            style={styles.input}
          />
        </View>

        {mode === 'signin' && (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push({ pathname: '/forgot-password', params: email.trim() ? { email: email.trim() } : {} })
            }
            hitSlop={8}
            style={styles.forgot}>
            <Text style={styles.forgotText}>ลืมรหัสผ่าน?</Text>
          </Pressable>
        )}

        {error && <Text style={styles.error}>{error}</Text>}
        {info && <Text style={styles.info}>{info}</Text>}

        <PrimaryButton
          title={busy ? 'กำลังดำเนินการ…' : mode === 'signin' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}
          arrow
          height={56}
          disabled={busy || !configured}
          onPress={submit}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: C.bg,
    },
    content: {
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      paddingHorizontal: 20,
      gap: 14,
    },
    circleBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 8,
    },
    badge: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: C.marigold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    h1: {
      fontFamily: Font.display,
      fontSize: 28,
      lineHeight: 40,
      color: C.text,
    },
    muted: {
      fontFamily: Font.regular,
      fontSize: 14,
      lineHeight: 22,
      color: C.muted,
      marginTop: -8,
    },
    notice: {
      borderRadius: 18,
      padding: 14,
      backgroundColor: C.warningBg,
    },
    noticeText: {
      fontFamily: Font.medium,
      fontSize: 13,
      lineHeight: 20,
      color: C.warningFg,
    },
    segment: {
      flexDirection: 'row',
      gap: 4,
      padding: 4,
      borderRadius: 26,
      backgroundColor: C.surface,
      marginTop: 6,
    },
    segBtn: {
      flex: 1,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segBtnActive: {
      backgroundColor: C.selectedBg,
    },
    segText: {
      fontFamily: Font.medium,
      fontSize: 15,
      color: C.segInactive,
    },
    segTextActive: {
      fontFamily: Font.semi,
      color: C.selectedFg,
    },
    field: {
      height: 56,
      borderRadius: 20,
      backgroundColor: C.surface,
      paddingHorizontal: 18,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    fieldLabel: {
      width: 64,
      fontFamily: Font.semi,
      fontSize: 13,
      color: C.muted,
    },
    input: {
      flex: 1,
      minWidth: 0,
      height: '100%',
      fontFamily: Font.regular,
      fontSize: 16,
      color: C.text,
    },
    forgot: {
      alignSelf: 'flex-end',
      minHeight: 32,
      justifyContent: 'center',
      marginTop: -4,
    },
    forgotText: {
      fontFamily: Font.semi,
      fontSize: 14,
      color: C.text,
      textDecorationLine: 'underline',
    },
    error: {
      fontFamily: Font.medium,
      fontSize: 14,
      lineHeight: 22,
      color: C.danger,
    },
    info: {
      fontFamily: Font.medium,
      fontSize: 14,
      lineHeight: 22,
      color: C.successFg,
      backgroundColor: C.successBg,
      borderRadius: 16,
      padding: 12,
      overflow: 'hidden',
    },
  }),
);
