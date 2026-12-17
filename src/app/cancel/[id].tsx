import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card } from '@/components/admin-ui';
import { PrimaryButton } from '@/components/primary-button';
import { Font } from '@/constants/theme';
import { formatBaht, formatThaiDate } from '@/lib/format';
import { policyLines, POLICY_LABEL } from '@/lib/refunds';
import { useBookings, type RefundQuote } from '@/store/bookings';
import { useTours } from '@/store/tours';
import { makeStyles } from '@/theme/theme-provider';

type State =
  | { kind: 'loading' }
  | { kind: 'quote'; quote: RefundQuote }
  | { kind: 'error'; message: string }
  | { kind: 'done'; quote: RefundQuote };

// ยกเลิกการจองที่ชำระแล้ว: ดูยอดคืนตามนโยบายของเอเจนซีก่อน แล้วจึงยืนยัน (id = booking id)
export default function CancelBookingScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings, cancelPaidBooking } = useBookings();
  const { getTour, refresh: refreshTours } = useTours();
  const booking = bookings.find((b) => b.id === id);
  const tour = getTour(booking?.tourId);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const bookingId = booking?.id;

  useEffect(() => {
    if (!bookingId) return;
    let cancelled = false;
    cancelPaidBooking(bookingId, false).then((res) => {
      if (cancelled) return;
      setState(res.data === null ? { kind: 'error', message: res.error } : { kind: 'quote', quote: res.data });
    });
    return () => {
      cancelled = true;
    };
    // ขอยอดใหม่เมื่อเปลี่ยนการจองเท่านั้น
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  const confirm = async () => {
    if (!bookingId) return;
    setBusy(true);
    const res = await cancelPaidBooking(bookingId, true);
    setBusy(false);
    if (res.data === null) {
      setState({ kind: 'error', message: res.error });
      return;
    }
    setState({ kind: 'done', quote: res.data });
    refreshTours();
  };

  if (!booking || !tour) {
    return (
      <AdminScreen title="ยกเลิกการจอง" backTo="/trips">
        <Banner kind="error">ไม่พบการจองนี้</Banner>
      </AdminScreen>
    );
  }

  // คืนเครดิตก่อน แล้วค่อยคืนเงิน (ตามฐานข้อมูล: credit_returned)
  const creditUsed = booking.creditUsed ?? 0;
  const split = (refund: number) => {
    const credit = Math.min(refund, creditUsed);
    return { credit, cash: refund - credit };
  };
  const refundText = (refund: number) => {
    const s = split(refund);
    return s.credit > 0
      ? `เงิน ${formatBaht(s.cash)} + เครดิต ${formatBaht(s.credit)}`
      : `เงิน ${formatBaht(s.cash)}`;
  };

  if (state.kind === 'done') {
    const q = state.quote;
    return (
      <AdminScreen title="ยกเลิกแล้ว" subtitle={`เลขที่จอง ${booking.code}`} backTo="/trips">
        <Banner kind="ok">
          {q.refundAmount > 0
            ? `ยกเลิกเรียบร้อย คืน${refundText(q.refundAmount)} (เงินคืนไปยังช่องทางที่ชำระ เครดิตคืนเข้ากระเป๋า · ระบบจำลอง ไม่มีการโอนเงินจริง)`
            : 'ยกเลิกเรียบร้อย การจองนี้ไม่ได้รับเงินคืนตามนโยบายของเอเจนซี'}
        </Banner>
        <PrimaryButton title="กลับไปทริปของฉัน" variant="ink" onPress={() => router.navigate('/trips')} />
      </AdminScreen>
    );
  }

  const q = state.kind === 'quote' ? state.quote : null;

  return (
    <AdminScreen title="ยกเลิกการจอง" subtitle={`เลขที่จอง ${booking.code}`} backTo="/trips">
      <Card title={tour.title}>
        <Row label="วันเดินทาง" value={formatThaiDate(booking.departure)} />
        <Row label="ผู้เดินทาง" value={`${booking.adults + booking.children} ท่าน`} />
        <Row label="ยอดที่ชำระ" value={formatBaht(booking.total)} />
        {creditUsed > 0 ? <Row label="จ่ายด้วยเครดิต" value={formatBaht(creditUsed)} /> : null}
      </Card>

      {state.kind === 'loading' && <Text style={styles.muted}>กำลังคำนวณยอดคืนเงิน…</Text>}
      {state.kind === 'error' && <Banner kind="error">{state.message}</Banner>}

      {q && (
        <>
          <Card title={`นโยบายยกเลิก · ${POLICY_LABEL[q.policy]}`}>
            {policyLines(q.policy).map((l) => (
              <Text key={l} style={styles.line}>
                • {l}
              </Text>
            ))}
          </Card>

          <View style={styles.result}>
            <Text style={styles.muted}>เหลือเวลาอีก {q.days} วันก่อนเดินทาง ได้รับเงินคืน {q.refundPct}%</Text>
            <Text style={styles.big}>{formatBaht(q.refundAmount)}</Text>
            {creditUsed > 0 && q.refundAmount > 0 && <Text style={styles.muted}>คืนเป็น{refundText(q.refundAmount)}</Text>}
            {q.refundAmount < q.total && (
              <Text style={styles.muted}>ไม่คืน {formatBaht(q.total - q.refundAmount)} (ค่ายกเลิกตามนโยบาย)</Text>
            )}
          </View>

          {q.refundAmount === 0 && (
            <Banner kind="warn">ยกเลิกตอนนี้จะไม่ได้รับเงินคืน ถ้ายังไปได้อยู่ แนะนำให้เก็บการจองไว้</Banner>
          )}

          <PrimaryButton
            title={busy ? 'กำลังยกเลิก…' : sure ? 'แตะอีกครั้งเพื่อยืนยันการยกเลิก' : 'ยกเลิกการจองนี้'}
            variant={sure ? 'ink' : 'muted'}
            disabled={busy}
            onPress={() => (sure ? confirm() : setSure(true))}
          />
          <Text style={styles.muted}>ยกเลิกแล้วกู้คืนไม่ได้ ที่นั่งจะถูกปล่อยให้ผู้อื่นจอง</Text>
        </>
      )}

      <PrimaryButton title="เก็บการจองไว้" variant={sure ? 'muted' : 'ink'} arrow onPress={() => router.navigate('/trips')} />
    </AdminScreen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
    value: { fontFamily: Font.semi, fontSize: 14, color: C.text, flexShrink: 1, textAlign: 'right' },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted, textAlign: 'center' },
    line: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.body },
    result: { alignItems: 'center', gap: 2, paddingVertical: 8 },
    big: { fontFamily: Font.display, fontSize: 34, lineHeight: 46, color: C.text },
  }),
);
