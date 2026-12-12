import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { AdminScreen, Banner } from '@/components/admin-ui';
import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { QrCode } from '@/components/qr-code';
import { Font } from '@/constants/theme';
import { formatBaht, formatThaiDate, todayIso } from '@/lib/format';
import { useBookings } from '@/store/bookings';
import { useTours } from '@/store/tours';
import { makeStyles, useColors } from '@/theme/theme-provider';

// ตั๋วเดินทาง: แสดง QR ให้ไกด์สแกนเช็กอินที่จุดนัดพบ (id = booking id)
export default function TicketScreen() {
  const styles = useStyles();
  const C = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings, reload } = useBookings();
  const { getTour } = useTours();
  const { width } = useWindowDimensions();
  const booking = bookings.find((b) => b.id === id);
  const tour = getTour(booking?.tourId);
  const today = todayIso();
  const waiting = booking?.status === 'ชำระแล้ว' && !booking.checkedInAt && booking.departure === today;

  // วันเดินทาง: เช็กสถานะเช็กอินทุก 10 วินาที ลูกค้าจะเห็นทันทีเมื่อไกด์สแกนแล้ว
  useEffect(() => {
    reload();
    if (!waiting) return;
    const t = setInterval(reload, 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  if (!booking || !tour) {
    return (
      <AdminScreen title="ตั๋วเดินทาง" backTo="/trips">
        <Banner kind="error">ไม่พบการจองนี้</Banner>
        <PrimaryButton title="กลับไปทริปของฉัน" variant="ink" onPress={() => router.navigate('/trips')} />
      </AdminScreen>
    );
  }

  const people = [`ผู้ใหญ่ ${booking.adults}`, booking.children > 0 ? `เด็ก ${booking.children}` : null]
    .filter(Boolean)
    .join(' · ');
  const qrSize = Math.min(240, width - 120);
  const paid = booking.status === 'ชำระแล้ว';

  return (
    <AdminScreen title="ตั๋วเดินทาง" subtitle={`เลขที่จอง ${booking.code}`} backTo="/trips">
      {!paid && (
        <Banner kind="error">
          {booking.status === 'ยกเลิก'
            ? `การจองนี้ถูกยกเลิกแล้ว ตั๋วใช้ไม่ได้${
                booking.refundAmount ? ` · คืนเงิน ${formatBaht(booking.refundAmount)} แล้ว` : ''
              }`
            : 'ชำระเงินก่อนจึงจะได้รับตั๋ว'}
        </Banner>
      )}

      <View style={styles.ticket}>
        <Text style={styles.agency}>{tour.agency?.name ?? 'TourDee'}</Text>
        <Text style={styles.title}>{tour.title}</Text>

        <View style={styles.qrBox}>
          {paid && booking.ticketToken ? (
            <View style={booking.checkedInAt ? styles.used : undefined}>
              <QrCode value={`TOURDEE:${booking.ticketToken}`} size={qrSize} />
            </View>
          ) : (
            <View style={[styles.qrPlaceholder, { width: qrSize, height: qrSize }]}>
              <Text style={styles.muted}>{paid ? 'ตั๋ว QR ยังไม่พร้อม แจ้งเลขที่จองกับไกด์แทนได้' : 'ยังไม่มี QR'}</Text>
            </View>
          )}
          <Text style={styles.code} selectable>
            {booking.code}
          </Text>
        </View>

        {booking.checkedInAt ? (
          <View style={styles.checked}>
            <Icon name="check" size={18} color={C.successFg} strokeWidth={2.6} />
            <Text style={styles.checkedText}>
              เช็กอินแล้ว เวลา{' '}
              {new Date(booking.checkedInAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
            </Text>
          </View>
        ) : paid ? (
          <Text style={styles.hint}>แสดง QR นี้กับไกด์ที่จุดนัดพบในวันเดินทาง ถ้าสแกนไม่ได้ ให้แจ้งเลขที่จองแทน</Text>
        ) : null}

        <View style={styles.dashed} />

        <Row label="วันเดินทาง" value={formatThaiDate(booking.departure)} />
        <Row label="ผู้เดินทาง" value={people} />
        <Row label="ชื่อผู้จอง" value={booking.contactName} />
        <Row label="เบอร์โทร" value={booking.contactPhone} />
        <Row label="ยอดชำระ" value={formatBaht(booking.total)} />
        {booking.discountPct ? (
          <Row
            label="ส่วนลดดีลไฟไหม้"
            value={`-${booking.discountPct}%${booking.originalTotal ? ` (ประหยัด ${formatBaht(booking.originalTotal - booking.total)})` : ''}`}
          />
        ) : null}
      </View>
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
    ticket: { borderRadius: 28, backgroundColor: C.surface, padding: 20, gap: 10 },
    agency: { fontFamily: Font.medium, fontSize: 13, color: C.muted, textAlign: 'center' },
    title: { fontFamily: Font.displaySemi, fontSize: 18, lineHeight: 26, color: C.text, textAlign: 'center' },
    qrBox: { alignItems: 'center', gap: 8, paddingVertical: 8 },
    qrPlaceholder: {
      borderRadius: 16,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: C.track,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
    },
    used: { opacity: 0.25 },
    code: { fontFamily: Font.display, fontSize: 22, letterSpacing: 2, color: C.text },
    hint: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted, textAlign: 'center' },
    checked: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      alignSelf: 'center',
      paddingHorizontal: 14,
      height: 36,
      borderRadius: 18,
      backgroundColor: C.successBg,
    },
    checkedText: { fontFamily: Font.semi, fontSize: 14, color: C.successFg },
    dashed: { borderTopWidth: 2, borderStyle: 'dashed', borderColor: C.dashed, marginVertical: 6 },
    row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted, textAlign: 'center' },
    value: { fontFamily: Font.semi, fontSize: 14, lineHeight: 20, color: C.text, flexShrink: 1, textAlign: 'right' },
  }),
);
