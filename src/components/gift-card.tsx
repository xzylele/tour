import { StyleSheet, Text, View } from 'react-native';

import { Font } from '@/constants/theme';
import { formatGiftCode, GIFT_DESIGNS, type GiftDesign } from '@/lib/gift';

// หน้าตาบัตรของขวัญ (ใช้ทั้งตัวอย่างตอนซื้อ และบัตรจริง)
export function GiftCardView(props: {
  amount: number;
  design: GiftDesign;
  recipient?: string;
  message?: string;
  code?: string | null;
  /** ซ่อนโค้ดเป็น •••• (เช่น ยังไม่ชำระ) */
  hideCode?: boolean;
}) {
  const d = GIFT_DESIGNS[props.design] ?? GIFT_DESIGNS.sea;
  const code = props.code ? formatGiftCode(props.code) : null;

  return (
    <View
      style={[styles.card, { backgroundColor: d.bg }]}
      accessible
      accessibilityLabel={`บัตรของขวัญ TourDee มูลค่า ${props.amount} บาท${props.recipient ? ` ถึง ${props.recipient}` : ''}${
        code && !props.hideCode ? ` โค้ด ${props.code?.split('').join(' ')}` : ''
      }`}>
      <View style={styles.top}>
        <Text style={[styles.brand, { color: d.accent }]}>TourDee · บัตรของขวัญ</Text>
        <Text style={styles.emoji} importantForAccessibility="no">
          {d.emoji}
        </Text>
      </View>
      <Text style={[styles.amount, { color: d.fg }]}>฿{props.amount.toLocaleString('th-TH')}</Text>
      {!!props.recipient && <Text style={[styles.to, { color: d.fg }]}>ถึง {props.recipient}</Text>}
      {!!props.message && (
        <Text style={[styles.message, { color: d.fg }]} numberOfLines={4}>
          “{props.message}”
        </Text>
      )}
      <View style={[styles.codeBox, { borderColor: d.accent }]}>
        <Text style={[styles.codeLabel, { color: d.accent }]}>โค้ด</Text>
        <Text style={[styles.code, { color: d.fg }]} selectable={!props.hideCode}>
          {code && !props.hideCode ? code : '••••-••••-••••'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, padding: 20, gap: 8, minHeight: 200 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontFamily: Font.semi, fontSize: 13 },
  emoji: { fontSize: 28 },
  amount: { fontFamily: Font.display, fontSize: 40, lineHeight: 52 },
  to: { fontFamily: Font.semi, fontSize: 16, lineHeight: 24 },
  message: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, opacity: 0.92 },
  codeBox: {
    marginTop: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 2,
  },
  codeLabel: { fontFamily: Font.medium, fontSize: 12 },
  code: { fontFamily: Font.display, fontSize: 22, lineHeight: 30, letterSpacing: 2 },
});
