import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Banner } from '@/components/admin-ui';
import { AgencyAvatar } from '@/components/agency-avatar';
import { Icon } from '@/components/icon';
import { Font } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { listConversations, type ChatSide, type Conversation } from '@/lib/chat';
import { useTours } from '@/store/tours';
import { makeStyles, useColors } from '@/theme/theme-provider';

export function chatTime(iso: string, now: number): string {
  const d = new Date(iso);
  const today = new Date(now);
  if (d.toDateString() === today.toDateString())
    return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  const days = Math.floor((now - d.getTime()) / 86_400_000);
  if (days < 7) return d.toLocaleDateString('th-TH', { weekday: 'short' });
  return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
}

/** รายการห้องแชท ใช้ทั้งฝั่งลูกค้า (side user) และกล่องข้อความเอเจนซี (side agency) */
export function ChatList({ side, userId, agencyId }: { side: ChatSide; userId?: string; agencyId?: string }) {
  const styles = useStyles();
  const C = useColors();
  const now = useNow(60_000);
  const { getTour } = useTours();
  const [items, setItems] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // โหลดใหม่ทุกครั้งที่กลับมาหน้านี้ (เช่น หลังอ่านแชท)
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const load = () =>
        listConversations(side, { userId, agencyId }).then((res) => {
          if (cancelled) return;
          setError(res.error);
          setItems(res.data ?? []);
        });
      load();
      const timer = setInterval(load, 20_000);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }, [side, userId, agencyId]),
  );

  if (error) return <Banner kind="error">{error}</Banner>;
  if (items === null) return <Text style={styles.muted}>กำลังโหลด…</Text>;
  if (items.length === 0)
    return (
      <View style={styles.empty}>
        <Icon name="chat" size={28} color={C.muted} />
        <Text style={styles.muted}>
          {side === 'user'
            ? 'ยังไม่มีแชท ถามเอเจนซีได้จากหน้าทัวร์ (ปุ่ม "ถามเอเจนซี") หรือจากตั๋วเดินทาง'
            : 'ยังไม่มีลูกค้าทักมา เมื่อมีคนถามจากหน้าทัวร์ ข้อความจะแสดงที่นี่'}
        </Text>
      </View>
    );

  return (
    <View style={styles.list}>
      {items.map((c) => {
        const unread = side === 'user' ? c.user_unread : c.agency_unread;
        const name = side === 'user' ? (c.agencies?.name ?? 'เอเจนซี') : c.customer_name;
        const mine = c.last_sender === side;
        const tour = c.tour_id ? getTour(c.tour_id) : undefined;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={`แชทกับ ${name}${unread > 0 ? ` ยังไม่อ่าน ${unread} ข้อความ` : ''}`}
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.id } })}
            style={({ pressed }) => [styles.item, unread > 0 && styles.itemUnread, pressed && styles.pressed]}>
            {side === 'user' && c.agencies ? (
              <AgencyAvatar id={c.agencies.id} name={c.agencies.name} size={44} logoUrl={c.agencies.logo_url} />
            ) : (
              <View style={styles.avatar}>
                <Icon name="user" size={20} color={C.onMarigold} filled />
              </View>
            )}
            <View style={styles.body}>
              <View style={styles.top}>
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                {c.last_message_at && <Text style={styles.time}>{chatTime(c.last_message_at, now)}</Text>}
              </View>
              {tour && (
                <Text style={styles.tour} numberOfLines={1}>
                  {tour.title}
                </Text>
              )}
              <View style={styles.top}>
                <Text style={[styles.preview, unread > 0 && styles.previewUnread]} numberOfLines={1}>
                  {mine ? 'คุณ: ' : ''}
                  {c.last_message}
                </Text>
                {unread > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
                  </View>
                )}
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    muted: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.muted, textAlign: 'center' },
    empty: { alignItems: 'center', gap: 10, paddingVertical: 32, paddingHorizontal: 16 },
    list: { gap: 8 },
    item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 22, backgroundColor: C.surface },
    itemUnread: { backgroundColor: C.marigoldSoft },
    pressed: { opacity: 0.6 },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.marigold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { flex: 1, minWidth: 0, gap: 2 },
    top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    name: { flex: 1, fontFamily: Font.semi, fontSize: 15, color: C.text },
    time: { fontFamily: Font.regular, fontSize: 12, color: C.muted },
    tour: { fontFamily: Font.medium, fontSize: 12, color: C.muted },
    preview: { flex: 1, fontFamily: Font.regular, fontSize: 13, color: C.body },
    previewUnread: { fontFamily: Font.semi, color: C.text },
    badge: {
      minWidth: 22,
      height: 22,
      borderRadius: 11,
      paddingHorizontal: 6,
      backgroundColor: C.text,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: { fontFamily: Font.semi, fontSize: 11, color: C.bg },
  }),
);
