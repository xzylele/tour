import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { AdminScreen, Banner, Card, ChipGroup, FormField, SmallButton } from '@/components/admin-ui';
import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { PushPrompt } from '@/components/push-prompt';
import { useNow } from '@/hooks/use-now';
import { Font } from '@/constants/theme';
import { formatBaht, formatThaiDate } from '@/lib/format';
import { useBookings, type PaymentMethod } from '@/store/bookings';
import { useTours } from '@/store/tours';
import { makeStyles, useColors } from '@/theme/theme-provider';

// หน้าชำระเงินแบบจำลอง (mockup): ไม่มีการตัดเงินจริง
// เมื่อต่อ payment gateway จริง ให้เปลี่ยนเฉพาะ payBooking() ใน store/bookings.tsx

const METHODS = ['promptpay', 'card'] as const satisfies readonly PaymentMethod[];
const METHOD_LABEL: Record<PaymentMethod, string> = { promptpay: 'พร้อมเพย์ (QR)', card: 'บัตรเครดิต/เดบิต' };

export default function PayScreen() {
  const styles = useStyles();
  const C = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings, payBooking } = useBookings();
  const { getTour, refresh: refreshTours } = useTours();
  const booking = bookings.find((b) => b.id === id);
  const tour = getTour(booking?.tourId);

  const [method, setMethod] = useState<PaymentMethod>('promptpay');
  const [card, setCard] = useState({ number: '', expiry: '', cvc: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const now = useNow();

  if (!booking || !tour) {
    return (
      <AdminScreen title="ชำระเงิน" backTo="/trips">
        <Banner kind="error">ไม่พบการจองนี้</Banner>
      </AdminScreen>
    );
  }

  const left = booking.paymentDueAt ? booking.paymentDueAt - now : null;
  const timeUp = expired || (left !== null && left <= 0);

  if (booking.status === 'ชำระแล้ว') {
    return (
      <AdminScreen title="ชำระเงินสำเร็จ" backTo="/trips">
        <View style={styles.success}>
          <View style={styles.successIcon}>
            <Icon name="check" size={34} color={C.onLime} strokeWidth={2.6} />
          </View>
          <Text style={styles.h1}>ชำระเงินเรียบร้อย</Text>
          <Text style={styles.center}>
            {tour.title}
            {'\n'}ออกเดินทาง {formatThaiDate(booking.departure)} · เลขที่จอง {booking.code}
          </Text>
          <PrimaryButton title="ดูทริปของฉัน" variant="ink" arrow onPress={() => router.navigate('/trips')} />
        </View>
        <PushPrompt compact />
      </AdminScreen>
    );
  }

  if (booking.status === 'ยกเลิก' || timeUp) {
    return (
      <AdminScreen title="ชำระเงิน" backTo="/trips">
        <Banner kind="error">
          {booking.status === 'ยกเลิก' && !timeUp
            ? 'การจองนี้ถูกยกเลิกแล้ว'
            : 'หมดเวลาชำระเงิน ระบบยกเลิกการจองและคืนที่นั่งแล้ว กรุณาจองใหม่'}
        </Banner>
        <PrimaryButton
          title="ดูทัวร์นี้อีกครั้ง"
          variant="ink"
          arrow
          onPress={() => router.replace({ pathname: '/tour/[id]', params: { id: tour.id } })}
        />
      </AdminScreen>
    );
  }

  const cardDigits = card.number.replace(/\D/g, '');
  const cardOk =
    cardDigits.length >= 15 && /^\d{2}\/\d{2}$/.test(card.expiry.trim()) && /^\d{3,4}$/.test(card.cvc.trim());
  const canPay = method === 'promptpay' || cardOk;

  const pay = async (simulateFail = false) => {
    setBusy(true);
    setError(null);
    const res = await payBooking(booking.id, method, simulateFail);
    setBusy(false);
    if (res.error) return setError(res.error);
    if (res.data === 'failed') setError('ชำระเงินไม่ผ่าน (จำลอง) ลองอีกครั้งหรือเปลี่ยนวิธีชำระ');
    if (res.data === 'expired') {
      setExpired(true);
      refreshTours();
    }
    // 'paid' / 'already_paid': สถานะการจองอัปเดตแล้ว หน้าจะแสดงหน้าสำเร็จเอง
  };

  return (
    <AdminScreen
      title="ชำระเงิน"
      subtitle={`เลขที่จอง ${booking.code}`}
      backTo="/trips"
      footer={
        <PrimaryButton
          title={busy ? 'กำลังชำระเงิน…' : `ชำระ ${formatBaht(booking.total)}`}
          arrow
          height={52}
          disabled={busy || !canPay}
          onPress={() => pay(false)}
        />
      }>
      <Banner kind="warn">โหมดจำลอง: ไม่มีการตัดเงินจริง ไม่ต้องกรอกข้อมูลบัตรจริง</Banner>

      <Card>
        <Text style={styles.title}>{tour.title}</Text>
        <Text style={styles.muted}>
          ออกเดินทาง {formatThaiDate(booking.departure)} · ผู้ใหญ่ {booking.adults} · เด็ก {booking.children}
        </Text>
        <View style={styles.totalRow}>
          <Text style={styles.muted}>ยอดชำระ</Text>
          <Text style={styles.total}>{formatBaht(booking.total)}</Text>
        </View>
        {left !== null && (
          <Text style={[styles.timer, left < 5 * 60 * 1000 && styles.timerUrgent]}>
            ชำระภายใน {formatLeft(left)} ไม่งั้นการจองจะถูกยกเลิกอัตโนมัติ
          </Text>
        )}
      </Card>

      <ChipGroup options={METHODS} value={method} onChange={setMethod} label={(m) => METHOD_LABEL[m]} />
      {error && <Banner kind="error">{error}</Banner>}

      {method === 'promptpay' ? (
        <Card title="สแกนจ่ายด้วยแอปธนาคาร">
          <View style={styles.qrWrap}>
            <MockQr seed={booking.code} />
          </View>
          <Text style={styles.center}>
            QR นี้เป็นตัวอย่าง สแกนจ่ายไม่ได้จริง{'\n'}กดปุ่มด้านล่างเพื่อจำลองว่าโอนเงินแล้ว
          </Text>
        </Card>
      ) : (
        <Card title="ข้อมูลบัตร (จำลอง)">
          <FormField
            label="หมายเลขบัตร"
            value={card.number}
            onChangeText={(v) => setCard((c) => ({ ...c, number: formatCard(v) }))}
            placeholder="4242 4242 4242 4242"
            keyboardType="number-pad"
            maxLength={19}
            hint="ใช้เลขทดสอบ 4242 4242 4242 4242"
          />
          <View style={styles.row}>
            <FormField
              label="วันหมดอายุ"
              value={card.expiry}
              onChangeText={(v) => setCard((c) => ({ ...c, expiry: formatExpiry(v) }))}
              placeholder="12/30"
              keyboardType="number-pad"
              maxLength={5}
            />
            <FormField
              label="CVC"
              value={card.cvc}
              onChangeText={(v) => setCard((c) => ({ ...c, cvc: v.replace(/\D/g, '') }))}
              placeholder="123"
              keyboardType="number-pad"
              maxLength={4}
              secureTextEntry
            />
          </View>
          <SmallButton
            title="ใส่บัตรทดสอบ"
            onPress={() => setCard({ number: '4242 4242 4242 4242', expiry: '12/30', cvc: '123' })}
          />
          <Text style={styles.muted}>ข้อมูลบัตรไม่ถูกส่งหรือบันทึกที่ไหน ระบบจำลองบันทึกแค่วิธีชำระเงิน</Text>
        </Card>
      )}

      <View style={styles.rowStart}>
        <SmallButton title="จำลองกรณีจ่ายไม่ผ่าน" variant="muted" disabled={busy || !canPay} onPress={() => pay(true)} />
      </View>
    </AdminScreen>
  );
}


function formatLeft(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h} ชม. ${m} นาที` : `${m}:${sec} นาที`;
}

const formatCard = (v: string) =>
  v
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

const formatExpiry = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

function Finder({ x, y }: { x: number; y: number }) {
  return (
    <>
      <Rect x={x} y={y} width={7} height={7} fill="#0B0F0F" />
      <Rect x={x + 1} y={y + 1} width={5} height={5} fill="#FFFFFF" />
      <Rect x={x + 2} y={y + 2} width={3} height={3} fill="#0B0F0F" />
    </>
  );
}

/** QR หน้าตาเหมือนจริง สร้างจากเลขที่จอง (ไม่ใช่ QR ที่สแกนได้) */
function MockQr({ seed }: { seed: string }) {
  const N = 25;
  const cells = useMemo(() => {
    let h = 2166136261;
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const out: [number, number][] = [];
    const finder = (x: number, y: number) =>
      (x < 7 && y < 7) || (x >= N - 7 && y < 7) || (x < 7 && y >= N - 7);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        if (finder(x, y)) continue;
        h = Math.imul(h ^ (x * 31 + y), 16777619);
        if ((h >>> 0) % 2 === 0) out.push([x, y]);
      }
    return out;
  }, [seed]);


  return (
    <Svg width={200} height={200} viewBox={`-2 -2 ${N + 4} ${N + 4}`} accessibilityLabel="QR พร้อมเพย์ตัวอย่าง">
      <Rect x={-2} y={-2} width={N + 4} height={N + 4} fill="#FFFFFF" />
      {cells.map(([x, y]) => (
        <Rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#0B0F0F" />
      ))}
      <Finder x={0} y={0} />
      <Finder x={N - 7} y={0} />
      <Finder x={0} y={N - 7} />
    </Svg>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    h1: { fontFamily: Font.display, fontSize: 24, lineHeight: 34, color: C.text },
    title: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 26, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    center: { fontFamily: Font.regular, fontSize: 13, lineHeight: 21, color: C.muted, textAlign: 'center' },
    totalRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 },
    total: { fontFamily: Font.display, fontSize: 26, lineHeight: 36, color: C.text },
    timer: { fontFamily: Font.medium, fontSize: 13, lineHeight: 20, color: C.warningFg },
    timerUrgent: { color: C.danger },
    qrWrap: { alignItems: 'center', padding: 12, borderRadius: 20, backgroundColor: '#FFFFFF', alignSelf: 'center' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    rowStart: { flexDirection: 'row' },
    success: { alignItems: 'center', gap: 12, paddingVertical: 40 },
    successIcon: {
      width: 76,
      height: 76,
      borderRadius: 38,
      backgroundColor: C.lime,
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
);
