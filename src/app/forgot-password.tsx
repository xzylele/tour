import { router, useLocalSearchParams } from 'expo-router';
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
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { HOME } from '@/constants/routes';
import { Font, MaxContentWidth } from '@/constants/theme';
import { useAuth } from '@/store/auth';
import { makeStyles, useAppTheme, useColors } from '@/theme/theme-provider';

// ขั้นตอน: 1) กรอกอีเมล → ส่งรหัส  2) กรอกรหัสจากอีเมล + รหัสผ่านใหม่
type Step = 'email' | 'reset' | 'done';

export default function ForgotPasswordScreen() {
  const styles = useStyles();
  const C = useColors();
  const { scheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string }>();
  const { configured, requestPasswordReset, verifyResetCode, updatePassword } = useAuth();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  // ยืนยันรหัสผ่านแล้ว (ถ้าตั้งรหัสใหม่ไม่สำเร็จ กดลองใหม่ได้โดยไม่ต้องใช้รหัสซ้ำ)
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const cleanEmail = email.trim().toLowerCase();
  const close = () => (router.canGoBack() ? router.back() : router.replace(HOME));

  const sendCode = async () => {
    setError(null);
    setInfo(null);
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return setError('กรุณากรอกอีเมลให้ถูกต้อง');
    setBusy(true);
    const res = await requestPasswordReset(cleanEmail);
    setBusy(false);
    if (res.error) return setError(res.error);
    setStep('reset');
    // Supabase ไม่บอกว่าอีเมลนี้มีบัญชีหรือไม่ (กันคนสุ่มเช็กอีเมล)
    setInfo(`ถ้ามีบัญชีของ ${cleanEmail} เราได้ส่งรหัสยืนยันไปแล้ว เช็กกล่องจดหมาย (และโฟลเดอร์สแปม)`);
  };

  const resetPassword = async () => {
    setError(null);
    const digits = code.replace(/\D/g, '');
    if (!verified && (digits.length < 6 || digits.length > 10)) return setError('กรุณากรอกรหัสจากอีเมลให้ครบ');
    if (password.length < 6) return setError('รหัสผ่านใหม่ต้องยาวอย่างน้อย 6 ตัวอักษร');
    if (password !== confirm) return setError('รหัสผ่านทั้งสองช่องไม่ตรงกัน');

    setBusy(true);
    if (!verified) {
      const v = await verifyResetCode(cleanEmail, digits);
      if (v.error) {
        setBusy(false);
        return setError(v.error);
      }
      setVerified(true);
    }
    const u = await updatePassword(password);
    setBusy(false);
    if (u.error) return setError(u.error);
    setInfo(null);
    setStep('done');
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" accessibilityLabel="กลับ" onPress={close} style={styles.circleBtn}>
          <Icon name="back" size={20} color={C.text} strokeWidth={2.2} />
        </Pressable>

        <View style={styles.badge}>
          <Icon name={step === 'done' ? 'check' : 'lock'} size={26} color={C.onMarigold} strokeWidth={2.2} />
        </View>

        {step === 'done' ? (
          <>
            <Text style={styles.h1} accessibilityRole="header">
              ตั้งรหัสผ่านใหม่แล้ว
            </Text>
            <Text style={styles.muted}>คุณเข้าสู่ระบบด้วย {cleanEmail} เรียบร้อย ใช้รหัสผ่านใหม่ในครั้งต่อไป</Text>
            <PrimaryButton
              title="ไปที่บัญชีของฉัน"
              arrow
              height={56}
              onPress={() => {
                if (router.canDismiss()) router.dismissAll();
                router.navigate('/profile');
              }}
            />
          </>
        ) : (
          <>
            <Text style={styles.h1} accessibilityRole="header">
              ลืมรหัสผ่าน
            </Text>
            <Text style={styles.muted}>
              {step === 'email'
                ? 'กรอกอีเมลที่ใช้สมัคร เราจะส่งรหัสยืนยันไปให้'
                : 'กรอกรหัสจากอีเมล แล้วตั้งรหัสผ่านใหม่'}
            </Text>

            {!configured && (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>ยังไม่ได้ตั้งค่า Supabase จึงใช้ฟังก์ชันนี้ไม่ได้</Text>
              </View>
            )}

            <Field
              label="อีเมล"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              keyboardAppearance={scheme}
              editable={step === 'email'}
            />

            {step === 'reset' && (
              <>
                {!verified && (
                  <Field
                    label="รหัส"
                    value={code}
                    onChangeText={setCode}
                    placeholder="รหัสตัวเลขจากอีเมล"
                    keyboardType="number-pad"
                    autoComplete="one-time-code"
                    textContentType="oneTimeCode"
                    maxLength={10}
                    keyboardAppearance={scheme}
                  />
                )}
                <Field
                  label="รหัสใหม่"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  secureTextEntry
                  autoComplete="new-password"
                  textContentType="newPassword"
                  keyboardAppearance={scheme}
                />
                <Field
                  label="ยืนยัน"
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง"
                  secureTextEntry
                  autoComplete="new-password"
                  textContentType="newPassword"
                  keyboardAppearance={scheme}
                  onSubmitEditing={resetPassword}
                />
              </>
            )}

            {info && <Text style={styles.info}>{info}</Text>}
            {error && <Text style={styles.error}>{error}</Text>}

            <PrimaryButton
              title={
                busy ? 'กำลังดำเนินการ…' : step === 'email' ? 'ส่งรหัสยืนยัน' : 'ตั้งรหัสผ่านใหม่'
              }
              arrow
              height={56}
              disabled={busy || !configured}
              onPress={step === 'email' ? sendCode : resetPassword}
            />

            {step === 'reset' && !verified && (
              <View style={styles.links}>
                <Pressable accessibilityRole="button" onPress={sendCode} disabled={busy} hitSlop={8}>
                  <Text style={styles.link}>ส่งรหัสอีกครั้ง</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setStep('email');
                    setCode('');
                    setError(null);
                    setInfo(null);
                  }}
                  hitSlop={8}>
                  <Text style={styles.link}>เปลี่ยนอีเมล</Text>
                </Pressable>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, ...input }: TextInputProps & { label: string }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View style={[styles.field, input.editable === false && styles.fieldLocked]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput {...input} accessibilityLabel={label} placeholderTextColor={C.placeholder} style={styles.input} />
    </View>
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
      marginBottom: 6,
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
    field: {
      height: 56,
      borderRadius: 20,
      backgroundColor: C.surface,
      paddingHorizontal: 18,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    fieldLocked: {
      opacity: 0.6,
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
    links: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 28,
      paddingVertical: 6,
    },
    link: {
      fontFamily: Font.semi,
      fontSize: 14,
      color: C.text,
      textDecorationLine: 'underline',
    },
  }),
);
