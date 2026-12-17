import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { AdminScreen, Banner, ChipGroup, FormField } from '@/components/admin-ui';
import { GiftCardView } from '@/components/gift-card';
import { PrimaryButton } from '@/components/primary-button';
import { Font } from '@/constants/theme';
import { formatBaht } from '@/lib/format';
import { createGift, GIFT_AMOUNTS, GIFT_DESIGNS, GIFT_MAX, GIFT_MIN, type GiftDesign } from '@/lib/gift';
import { useAuth } from '@/store/auth';
import { makeStyles, useAppTheme, useColors } from '@/theme/theme-provider';

const DESIGNS = Object.keys(GIFT_DESIGNS) as GiftDesign[];
// ChipGroup รับเฉพาะ string: เก็บมูลค่าเป็นข้อความ
const AMOUNT_CHOICES: string[] = [...GIFT_AMOUNTS.map(String), 'custom'];

// ซื้อบัตรของขวัญ: เลือกมูลค่า ลาย ชื่อผู้รับ ข้อความ → ไปหน้าชำระเงิน
export default function NewGiftScreen() {
  const styles = useStyles();
  const C = useColors();
  const { scheme } = useAppTheme();
  const { configured, user } = useAuth();
  const [choice, setChoice] = useState<string>('1000');
  const [custom, setCustom] = useState('');
  const [design, setDesign] = useState<GiftDesign>('sea');
  const [recipient, setRecipient] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!configured || !user) {
    return (
      <AdminScreen title="ส่งบัตรของขวัญ" backTo="/gifts">
        <Text style={styles.muted}>เข้าสู่ระบบเพื่อซื้อบัตรของขวัญ</Text>
        <PrimaryButton title="เข้าสู่ระบบ" onPress={() => router.push('/login')} />
      </AdminScreen>
    );
  }

  const amount = Number(choice === 'custom' ? custom : choice) || 0;
  const amountError =
    amount < GIFT_MIN || amount > GIFT_MAX || amount % 100 !== 0
      ? `มูลค่า ${formatBaht(GIFT_MIN)}-${formatBaht(GIFT_MAX)} ลงท้ายด้วย 00`
      : null;

  const submit = async () => {
    if (amountError) return setError(amountError);
    setBusy(true);
    setError(null);
    const res = await createGift({ amount, recipient, message, design });
    setBusy(false);
    if (res.data === null) return setError(res.error);
    router.replace({ pathname: '/gifts/[id]', params: { id: res.data } });
  };

  return (
    <AdminScreen
      title="ส่งบัตรของขวัญ"
      subtitle="ให้คนที่คุณรักไปเที่ยว ใช้จ่ายค่าทัวร์ได้เต็มจำนวน"
      backTo="/gifts"
      footer={
        <PrimaryButton
          title={busy ? 'กำลังสร้างบัตร…' : `ไปชำระเงิน ${formatBaht(amountError ? 0 : amount)}`}
          arrow
          height={52}
          disabled={busy || !!amountError}
          onPress={submit}
        />
      }>
      <GiftCardView amount={amountError ? 0 : amount} design={design} recipient={recipient.trim()} message={message.trim()} hideCode />

      <View style={styles.block}>
        <Text style={styles.h2}>มูลค่า</Text>
        <ChipGroup
          options={AMOUNT_CHOICES}
          value={choice}
          onChange={setChoice}
          label={(a) => (a === 'custom' ? 'ระบุเอง' : formatBaht(Number(a)))}
        />
        {choice === 'custom' && (
          <TextInput
            value={custom}
            onChangeText={(v) => setCustom(v.replace(/\D/g, '').slice(0, 5))}
            placeholder={`${GIFT_MIN}-${GIFT_MAX}`}
            placeholderTextColor={C.placeholder}
            keyboardType="number-pad"
            keyboardAppearance={scheme}
            accessibilityLabel="มูลค่าบัตร (บาท)"
            style={styles.input}
          />
        )}
        {choice === 'custom' && amountError && <Text style={styles.err}>{amountError}</Text>}
      </View>

      <View style={styles.block}>
        <Text style={styles.h2}>ลายบัตร</Text>
        <ChipGroup options={DESIGNS} value={design} onChange={setDesign} label={(d) => GIFT_DESIGNS[d].label} />
      </View>

      <FormField label="ชื่อผู้รับ (ไม่บังคับ)" value={recipient} onChangeText={setRecipient} placeholder="เช่น คุณแม่" maxLength={60} />
      <FormField
        label="ข้อความ (ไม่บังคับ)"
        value={message}
        onChangeText={setMessage}
        placeholder="สุขสันต์วันเกิด ไปเที่ยวให้สนุกนะ"
        maxLength={200}
        multiline
      />

      {error && <Banner kind="error">{error}</Banner>}
      <Text style={styles.muted}>
        หลังชำระเงินจะได้โค้ดบัตร ส่งให้ผู้รับทางแชทหรือข้อความได้เลย บัตรมีอายุ 3 ปี ใช้แทนเงินค่าทัวร์ได้เต็มจำนวน
        (ระบบชำระเงินจำลอง ไม่มีการตัดเงินจริง)
      </Text>
    </AdminScreen>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    h2: { fontFamily: Font.displaySemi, fontSize: 16, lineHeight: 24, color: C.text },
    block: { gap: 8 },
    input: {
      height: 50,
      borderRadius: 18,
      backgroundColor: C.surfaceMuted,
      paddingHorizontal: 16,
      fontFamily: Font.semi,
      fontSize: 16,
      color: C.text,
    },
    err: { fontFamily: Font.medium, fontSize: 13, color: C.danger },
  }),
);
