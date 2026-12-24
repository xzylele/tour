import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Font } from '@/constants/theme';
import { enablePush, pushPermission, pushUnavailableReason } from '@/lib/notifications';
import { useAuth } from '@/store/auth';
import { makeStyles, useColors } from '@/theme/theme-provider';

type Perm = 'granted' | 'denied' | 'undetermined' | 'unavailable' | 'loading';

/**
 * การ์ดชวนเปิดการแจ้งเตือน (หน้าบัญชี, หลังชำระเงิน)
 * compact = แสดงเฉพาะตอนยังไม่เปิด และซ่อนเมื่อเครื่องรับ push ไม่ได้
 */
export function PushPrompt({ compact = false }: { compact?: boolean }) {
  const styles = useStyles();
  const C = useColors();
  const { configured, user } = useAuth();
  const [perm, setPerm] = useState<Perm>('loading');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    pushPermission().then((p) => {
      if (!cancelled) setPerm(p);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!configured || !user || perm === 'loading') return null;
  if (compact && perm !== 'undetermined') return null;

  const reason = pushUnavailableReason();
  const onEnable = async () => {
    setBusy(true);
    setMsg(null);
    const res = await enablePush();
    setBusy(false);
    if (res.data === null) setMsg(res.error);
    setPerm(await pushPermission());
  };

  const text =
    perm === 'granted'
      ? 'เปิดอยู่ คุณจะได้รับแจ้งเมื่อชำระเงิน คืนเงิน และเตือนก่อนเดินทาง 1 วัน'
      : perm === 'unavailable'
        ? (reason ?? 'เครื่องนี้รับ push ไม่ได้')
        : perm === 'denied'
          ? 'ปิดอยู่ เปิดได้ที่การตั้งค่าของเครื่อง → TourDee → การแจ้งเตือน'
          : 'รับแจ้งเตือนเมื่อชำระเงินสำเร็จ คืนเงิน และเตือนก่อนเดินทาง 1 วันพร้อมตั๋ว';

  return (
    <View style={styles.card}>
      <View style={styles.icon}>
        <Icon name="bell" size={18} color={C.onMarigold} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>การแจ้งเตือน{perm === 'granted' ? ' · เปิดอยู่' : ''}</Text>
        <Text style={styles.text}>{text}</Text>
        {perm !== 'unavailable' && <Text style={styles.text}>อีเมลยืนยันจะส่งไปที่ {user.email} ด้วย</Text>}
        {msg ? <Text style={styles.error}>{msg}</Text> : null}
      </View>
      {perm === 'undetermined' && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={onEnable}
          style={[styles.btn, busy && styles.btnBusy]}>
          <Text style={styles.btnText}>{busy ? '…' : 'เปิด'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 20,
      backgroundColor: C.surface,
    },
    icon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: C.marigold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { flex: 1, gap: 2 },
    title: { fontFamily: Font.semi, fontSize: 14, color: C.text },
    text: { fontFamily: Font.regular, fontSize: 12, lineHeight: 18, color: C.muted },
    error: { fontFamily: Font.medium, fontSize: 12, lineHeight: 18, color: C.danger },
    btn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: C.selectedBg },
    btnBusy: { opacity: 0.6 },
    btnText: { fontFamily: Font.semi, fontSize: 13, color: C.selectedFg },
  }),
);
