import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AgencyAvatar } from '@/components/agency-avatar';
import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { HOME } from '@/constants/routes';
import { Font } from '@/constants/theme';
import {
  AGENCY_QUICK_REPLIES,
  CUSTOMER_STARTERS,
  MESSAGE_MAX,
  getConversation,
  listMessages,
  markConversationRead,
  sendMessage,
  startConversation,
  subscribeConversation,
  type ChatMessage,
  type ChatSide,
  type Conversation,
} from '@/lib/chat';
import { useAuth } from '@/store/auth';
import { useTours } from '@/store/tours';
import { makeStyles, useAppTheme, useColors } from '@/theme/theme-provider';

const MAX_W = 720;

/** รวมข้อความ (ไม่ซ้ำ id) เรียงใหม่สุดก่อน สำหรับ FlatList แบบ inverted */
function merge(list: ChatMessage[], add: ChatMessage[]): ChatMessage[] {
  const map = new Map<number, ChatMessage>();
  for (const m of list) map.set(m.id, m);
  for (const m of add) map.set(m.id, m);
  return [...map.values()].sort((a, b) => b.id - a.id);
}

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
}

// ห้องแชทลูกค้า ↔ เอเจนซี
// /chat/new?agency=<id>&tour=<id> = เปิดห้อง (หรือห้องเดิม) แล้วเปลี่ยนเป็น /chat/<conversation id>
export default function ChatScreen() {
  const styles = useStyles();
  const C = useColors();
  const { scheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; agency?: string; tour?: string }>();
  const id = params.id;
  const isNew = id === 'new';
  const { configured, loading, user } = useAuth();
  const userId = user?.id;
  const { getTour } = useTours();

  const [conv, setConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  // ทัวร์ที่ถาม: แนบไปกับข้อความถัดไป (มาจากปุ่ม "ถามเอเจนซี" ในหน้าทัวร์/ตั๋ว)
  const [tourTag, setTourTag] = useState<string | null>(params.tour ?? null);
  const tempId = useRef(-1);
  // ฝั่งของฉันในห้องนี้ (ใช้ใน callback ของ Realtime)
  const sideRef = useRef<ChatSide | null>(null);

  const side: ChatSide | null = conv && userId ? (conv.user_id === userId ? 'user' : 'agency') : null;

  // เปิดห้องใหม่จากปุ่ม "ถามเอเจนซี"
  useEffect(() => {
    if (!isNew || !configured || !userId || !params.agency) return;
    let cancelled = false;
    startConversation(params.agency, params.tour).then((res) => {
      if (cancelled) return;
      if (res.data === null) setError(res.error);
      else router.replace({ pathname: '/chat/[id]', params: { id: res.data, ...(params.tour ? { tour: params.tour } : {}) } });
    });
    return () => {
      cancelled = true;
    };
  }, [isNew, configured, userId, params.agency, params.tour]);

  // โหลดห้อง + ข้อความ, ฟังแบบเรียลไทม์, และดึงซ้ำทุก 15 วินาทีเผื่อ Realtime ใช้ไม่ได้
  useEffect(() => {
    if (isNew || !configured || !userId || !id) return;
    let cancelled = false;
    const refresh = async () => {
      const [c, m] = await Promise.all([getConversation(id), listMessages(id)]);
      if (cancelled) return;
      if (c.error !== null) {
        setError(c.error);
        setLoaded(true);
        return;
      }
      if (c.data === null) {
        setError('ไม่พบห้องแชทนี้ หรือคุณไม่มีสิทธิ์เปิด');
        setLoaded(true);
        return;
      }
      setConv(c.data);
      if (m.data) {
        const latest = m.data;
        setMessages((prev) => merge(prev, latest));
        setHasMore((prev) => (prev ? latest.length >= 40 : prev));
      }
      setLoaded(true);
      const mySide: ChatSide = c.data.user_id === userId ? 'user' : 'agency';
      sideRef.current = mySide;
      if ((mySide === 'user' ? c.data.user_unread : c.data.agency_unread) > 0) markConversationRead(id);
    };
    refresh();
    const timer = setInterval(refresh, 15_000);
    const unsubscribe = subscribeConversation(id, {
      onMessage: (m) => {
        setMessages((prev) => merge(prev, [m]));
        if (sideRef.current && m.sender_role !== sideRef.current) markConversationRead(id);
      },
      onConversation: (patch) => setConv((prev) => (prev ? { ...prev, ...patch, agencies: prev.agencies } : prev)),
    });
    return () => {
      cancelled = true;
      clearInterval(timer);
      unsubscribe();
    };
  }, [isNew, configured, userId, id]);

  const loadOlder = useCallback(async () => {
    if (!hasMore || messages.length === 0 || !id) return;
    const oldest = messages[messages.length - 1].id;
    if (oldest < 0) return;
    const res = await listMessages(id, oldest);
    if (res.data) {
      const older = res.data;
      setMessages((prev) => merge(prev, older));
      if (older.length < 40) setHasMore(false);
    }
  }, [hasMore, messages, id]);

  const send = async (raw: string) => {
    const body = raw.trim();
    if (!body || sending || !conv || !side) return;
    setSending(true);
    setSendError(null);
    const temp: ChatMessage = {
      id: tempId.current--,
      conversation_id: conv.id,
      sender_role: side,
      body,
      tour_id: tourTag,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [temp, ...prev]);
    setText('');
    const res = await sendMessage(conv.id, body, tourTag);
    setSending(false);
    if (res.data === null) {
      setMessages((prev) => prev.filter((m) => m.id !== temp.id));
      setText(body);
      setSendError(res.error);
      return;
    }
    const real = { ...temp, id: res.data.id, created_at: res.data.created_at };
    setMessages((prev) => merge(prev.filter((m) => m.id !== temp.id), [real]));
    setTourTag(null);
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace(side === 'agency' ? '/admin/inbox' : HOME));

  // ---------- สถานะพิเศษ ----------
  const shownError = isNew && !params.agency ? 'ไม่พบเอเจนซีที่จะคุยด้วย' : error;
  if (!configured || (!loading && !user)) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Icon name="chat" size={32} color={C.muted} />
        <Text style={styles.centerText}>เข้าสู่ระบบเพื่อคุยกับเอเจนซี</Text>
        {configured && <PrimaryButton title="เข้าสู่ระบบ" variant="ink" arrow onPress={() => router.push('/login')} />}
        <PrimaryButton title="กลับ" variant="muted" onPress={goBack} />
      </View>
    );
  }
  if (shownError) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Icon name="chat" size={32} color={C.muted} />
        <Text style={styles.centerText}>{shownError}</Text>
        <PrimaryButton title="กลับ" variant="muted" onPress={goBack} />
      </View>
    );
  }
  if (isNew || !loaded || !conv || !side) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={C.text} />
      </View>
    );
  }

  const title = side === 'user' ? (conv.agencies?.name ?? 'เอเจนซี') : conv.customer_name;
  const subtitle = side === 'user' ? 'เอเจนซีทัวร์ · ตอบกลับในแอป' : 'ลูกค้า · ทุกคนในทีมเห็นแชทนี้';
  const otherRead = side === 'user' ? conv.agency_read_at : conv.user_read_at;
  const myLatest = messages.find((m) => m.sender_role === side);
  const tagTour = tourTag ? getTour(tourTag) : undefined;
  const suggestions = side === 'agency' ? AGENCY_QUICK_REPLIES : messages.length === 0 ? CUSTOMER_STARTERS : [];

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      {/* หัวห้อง */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.headerInner}>
          <Pressable accessibilityRole="button" accessibilityLabel="กลับ" onPress={goBack} style={styles.circleBtn}>
            <Icon name="back" size={20} color={C.text} strokeWidth={2.2} />
          </Pressable>
          <Pressable
            disabled={side !== 'user'}
            accessibilityRole={side === 'user' ? 'link' : undefined}
            accessibilityLabel={side === 'user' ? `ดูเอเจนซี ${title}` : undefined}
            onPress={() => router.push({ pathname: '/agency/[id]', params: { id: conv.agency_id } })}
            style={styles.who}>
            {side === 'user' && conv.agencies ? (
              <AgencyAvatar id={conv.agencies.id} name={conv.agencies.name} size={40} logoUrl={conv.agencies.logo_url} />
            ) : (
              <View style={styles.avatar}>
                <Icon name="user" size={18} color={C.onMarigold} filled />
              </View>
            )}
            <View style={styles.flex}>
              <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                {title}
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
          </Pressable>
        </View>
      </View>

      {/* ข้อความ */}
      <FlatList
        inverted
        data={messages}
        keyExtractor={(m) => String(m.id)}
        onEndReached={loadOlder}
        onEndReachedThreshold={0.3}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>
              {side === 'user'
                ? `ถามอะไรก็ได้เกี่ยวกับทัวร์ของ ${title} ทีมงานจะได้รับแจ้งเตือนและตอบในแอปนี้`
                : 'ยังไม่มีข้อความ'}
            </Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const mine = item.sender_role === side;
          const older = messages[index + 1];
          const showDay = !older || new Date(older.created_at).toDateString() !== new Date(item.created_at).toDateString();
          const pending = item.id < 0;
          const tour = item.tour_id ? getTour(item.tour_id) : undefined;
          const isLatestMine = myLatest?.id === item.id;
          const read = !pending && !!otherRead && otherRead >= item.created_at;
          return (
            <View>
              {showDay && <Text style={styles.day}>{dayLabel(item.created_at)}</Text>}
              <View style={[styles.row, mine && styles.rowMine]}>
                <View style={[styles.bubbleCol, mine && styles.bubbleColMine]}>
                  {tour && (
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel={`ทัวร์ที่ถาม ${tour.title}`}
                      onPress={() => router.push({ pathname: '/tour/[id]', params: { id: tour.id } })}
                      style={styles.tourRef}>
                      <Icon name="compass" size={14} color={C.text} />
                      <Text style={styles.tourRefText} numberOfLines={1}>
                        {tour.title}
                      </Text>
                    </Pressable>
                  )}
                  <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs, pending && styles.pending]}>
                    <Text style={[styles.msg, mine && styles.msgMine]} selectable>
                      {item.body}
                    </Text>
                  </View>
                  <Text style={styles.meta}>
                    {pending ? 'กำลังส่ง…' : timeLabel(item.created_at)}
                    {mine && isLatestMine && !pending ? (read ? ' · อ่านแล้ว' : ' · ส่งแล้ว') : ''}
                  </Text>
                </View>
              </View>
            </View>
          );
        }}
      />

      {/* ช่องพิมพ์ */}
      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.composerInner}>
          {sendError && <Text style={styles.sendError}>{sendError}</Text>}
          {tourTag && (
            <View style={styles.tagRow}>
              <Icon name="compass" size={14} color={C.text} />
              <Text style={styles.tagText} numberOfLines={1}>
                ถามเกี่ยวกับ: {tagTour?.title ?? tourTag}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="ไม่แนบทัวร์"
                hitSlop={10}
                onPress={() => setTourTag(null)}>
                <Icon name="close" size={14} color={C.muted} />
              </Pressable>
            </View>
          )}
          {suggestions.length > 0 && (
            <FlatList
              horizontal
              data={suggestions}
              keyExtractor={(s) => s}
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.chips}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`ส่ง: ${item}`}
                  disabled={sending}
                  onPress={() => send(item)}
                  style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
                  <Text style={styles.chipText}>{item}</Text>
                </Pressable>
              )}
            />
          )}
          <View style={styles.inputRow}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="พิมพ์ข้อความ…"
              placeholderTextColor={C.placeholder}
              keyboardAppearance={scheme}
              multiline
              maxLength={MESSAGE_MAX}
              accessibilityLabel="ข้อความ"
              style={styles.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ส่งข้อความ"
              accessibilityState={{ disabled: !text.trim() || sending }}
              disabled={!text.trim() || sending}
              onPress={() => send(text)}
              style={[styles.sendBtn, (!text.trim() || sending) && styles.sendBtnOff]}>
              <Icon name="send" size={20} color={C.onMarigold} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    flex: { flex: 1, minWidth: 0 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: C.bg },
    centerText: { fontFamily: Font.regular, fontSize: 15, lineHeight: 24, color: C.body, textAlign: 'center' },
    header: {
      paddingHorizontal: 16,
      paddingBottom: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.track,
      backgroundColor: C.bg,
    },
    headerInner: { width: '100%', maxWidth: MAX_W, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10 },
    circleBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    who: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: C.marigold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 25, color: C.text },
    subtitle: { fontFamily: Font.regular, fontSize: 12, color: C.muted },
    listContent: { width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
    emptyWrap: { paddingVertical: 32, paddingHorizontal: 12 },
    emptyText: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.muted, textAlign: 'center' },
    day: {
      alignSelf: 'center',
      fontFamily: Font.medium,
      fontSize: 12,
      color: C.muted,
      marginVertical: 10,
    },
    row: { flexDirection: 'row', justifyContent: 'flex-start' },
    rowMine: { justifyContent: 'flex-end' },
    bubbleCol: { maxWidth: '80%', alignItems: 'flex-start', gap: 3 },
    bubbleColMine: { alignItems: 'flex-end' },
    tourRef: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      maxWidth: '100%',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 14,
      backgroundColor: C.surfaceMuted,
    },
    tourRefText: { flexShrink: 1, fontFamily: Font.medium, fontSize: 12, color: C.text },
    bubble: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20 },
    bubbleMine: { backgroundColor: C.marigold, borderBottomRightRadius: 6 },
    bubbleTheirs: { backgroundColor: C.surface, borderBottomLeftRadius: 6 },
    pending: { opacity: 0.6 },
    msg: { fontFamily: Font.regular, fontSize: 15, lineHeight: 23, color: C.text },
    msgMine: { color: C.onMarigold },
    meta: { fontFamily: Font.regular, fontSize: 11, color: C.muted, marginHorizontal: 6, marginBottom: 4 },
    composer: {
      paddingTop: 10,
      paddingHorizontal: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.track,
      backgroundColor: C.bg,
    },
    composerInner: { width: '100%', maxWidth: MAX_W, alignSelf: 'center', gap: 8 },
    sendError: { fontFamily: Font.medium, fontSize: 13, color: C.warningFg },
    tagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      maxWidth: '100%',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 14,
      backgroundColor: C.marigoldSoft,
    },
    tagText: { flexShrink: 1, fontFamily: Font.medium, fontSize: 12, color: C.text },
    chips: { gap: 8 },
    chip: {
      minHeight: 36,
      paddingHorizontal: 14,
      borderRadius: 18,
      backgroundColor: C.surface,
      justifyContent: 'center',
    },
    chipText: { fontFamily: Font.medium, fontSize: 13, color: C.text },
    pressed: { opacity: 0.6 },
    inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    input: {
      flex: 1,
      minHeight: 48,
      maxHeight: 140,
      borderRadius: 24,
      backgroundColor: C.surface,
      paddingHorizontal: 16,
      paddingTop: 13,
      paddingBottom: 13,
      fontFamily: Font.regular,
      fontSize: 15,
      color: C.text,
    },
    sendBtn: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: C.marigold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sendBtnOff: { opacity: 0.4 },
  }),
);
