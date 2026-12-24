import { StyleSheet, Text, View } from 'react-native';

import { Font } from '@/constants/theme';
import { useBookings } from '@/store/bookings';
import { makeStyles } from '@/theme/theme-provider';

/** แถบบอกว่ากำลังดูตั๋วที่เก็บไว้ในเครื่อง (ไม่แสดงเมื่อโหลดจากเซิร์ฟเวอร์ได้) */
export function OfflineBanner({ note }: { note: string }) {
  const styles = useStyles();
  const { offlineSince } = useBookings();
  if (offlineSince === null) return null;
  const when = new Date(offlineSince).toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <View style={styles.box} accessibilityRole="alert">
      <Text style={styles.title}>เชื่อมต่อไม่ได้ · ข้อมูลเมื่อ {when} น.</Text>
      <Text style={styles.text}>{note}</Text>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    box: { borderRadius: 16, backgroundColor: C.warningBg, paddingHorizontal: 16, paddingVertical: 12, gap: 2 },
    title: { fontFamily: Font.semi, fontSize: 14, lineHeight: 22, color: C.warningFg },
    text: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.warningFg },
  }),
);
