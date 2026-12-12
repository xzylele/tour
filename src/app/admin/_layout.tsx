import { router, Stack } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { HOME } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import { useAuth } from '@/store/auth';
import { makeStyles, useColors } from '@/theme/theme-provider';

// หน้าหลังบ้านทั้งหมดอยู่ใต้ /admin — เข้าได้เฉพาะผู้ดูแลแพลตฟอร์ม (ตาราง admins) และสมาชิกเอเจนซี
// (การซ่อนหน้านี้เป็นแค่ UX สิทธิ์จริงถูกบังคับด้วย RLS ในฐานข้อมูล)
export default function AdminLayout() {
  const styles = useStyles();
  const C = useColors();
  const { configured, loading, user, adminLoading } = useAuth();
  const scope = useBackOffice();

  if (loading || adminLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={C.text} />
      </View>
    );
  }

  if (!configured || !user || scope.mode === 'none') {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>สำหรับเอเจนซีและผู้ดูแลเท่านั้น</Text>
        <Text style={styles.muted}>
          {!configured
            ? 'ยังไม่ได้ตั้งค่า Supabase'
            : !user
              ? 'กรุณาเข้าสู่ระบบด้วยบัญชีเอเจนซีหรือผู้ดูแล'
              : 'บัญชีนี้ยังไม่ได้เป็นเอเจนซี สมัครได้ที่หน้า บัญชี → ขายทัวร์กับ TourDee'}
        </Text>
        {configured && !user ? (
          <PrimaryButton title="เข้าสู่ระบบ" variant="ink" arrow onPress={() => router.push('/login')} />
        ) : (
          <PrimaryButton title="กลับหน้าแรก" variant="ink" onPress={() => router.replace(HOME)} />
        )}
      </View>
    );
  }

  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />;
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      padding: 24,
      backgroundColor: C.bg,
    },
    title: { fontFamily: Font.display, fontSize: 22, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.muted, textAlign: 'center' },
  }),
);
