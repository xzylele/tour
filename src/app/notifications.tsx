import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner } from '@/components/admin-ui';
import { PrimaryButton } from '@/components/primary-button';
import { PushPrompt } from '@/components/push-prompt';
import { Font } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { listNotifications, markNotificationsRead, type AppNotification } from '@/lib/notifications';
import { useAuth } from '@/store/auth';
import { makeStyles } from '@/theme/theme-provider';

function ago(iso: string, now: number): string {
  const min = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  if (min < 1) return 'เมื่อสักครู่';
  if (min < 60) return `${min} นาทีที่แล้ว`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} ชั่วโมงที่แล้ว`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d} วันที่แล้ว` : new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
}

// กล่องแจ้งเตือน: ทุกอย่างที่ส่งเป็น push/อีเมลจะอยู่ที่นี่ด้วย (เปิดหน้านี้ = อ่านแล้วทั้งหมด)
export default function NotificationsScreen() {
  const styles = useStyles();
  const { configured, user } = useAuth();
  const now = useNow(60_000);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const userId = user?.id;

  useEffect(() => {
    if (!configured || !userId) return;
    let cancelled = false;
    listNotifications().then((res) => {
      if (cancelled) return;
      if (res.data === null) {
        setError(res.error);
        setItems([]);
        return;
      }
      setItems(res.data);
      if (res.data.some((n) => !n.read_at)) markNotificationsRead();
    });
    return () => {
      cancelled = true;
    };
  }, [configured, userId]);

  if (!configured || !user) {
    return (
      <AdminScreen title="แจ้งเตือน">
        <Text style={styles.muted}>เข้าสู่ระบบเพื่อดูแจ้งเตือนการจองและการเดินทาง</Text>
        <PrimaryButton title="เข้าสู่ระบบ" onPress={() => router.push('/login')} />
      </AdminScreen>
    );
  }

  return (
    <AdminScreen title="แจ้งเตือน">
      <PushPrompt />
      {error && <Banner kind="error">{error}</Banner>}
      {items === null && <Text style={styles.muted}>กำลังโหลด…</Text>}
      {items?.length === 0 && !error && (
        <Text style={styles.muted}>ยังไม่มีแจ้งเตือน เมื่อจอง ชำระเงิน หรือใกล้วันเดินทาง จะแสดงที่นี่</Text>
      )}
      <View style={styles.list}>
        {items?.map((n) => {
          const unread = !n.read_at;
          const content = (
            <>
              {unread && <View style={styles.dot} />}
              <View style={styles.body}>
                <Text style={styles.title}>{n.title}</Text>
                <Text style={styles.text}>{n.body}</Text>
                <Text style={styles.time}>{ago(n.created_at, now)}</Text>
              </View>
            </>
          );
          return n.url ? (
            <Pressable
              key={n.id}
              accessibilityRole="button"
              accessibilityLabel={`${unread ? 'ยังไม่อ่าน ' : ''}${n.title}`}
              onPress={() => router.push(n.url as Href)}
              style={[styles.item, unread && styles.itemUnread]}>
              {content}
            </Pressable>
          ) : (
            <View key={n.id} style={[styles.item, unread && styles.itemUnread]}>
              {content}
            </View>
          );
        })}
      </View>
    </AdminScreen>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    muted: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.muted },
    list: { gap: 8 },
    item: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 20, backgroundColor: C.surface },
    itemUnread: { backgroundColor: C.marigoldSoft },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.marigoldDot, marginTop: 7 },
    body: { flex: 1, gap: 2 },
    title: { fontFamily: Font.semi, fontSize: 14, color: C.text },
    text: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.body },
    time: { fontFamily: Font.regular, fontSize: 12, color: C.muted, marginTop: 2 },
  }),
);
