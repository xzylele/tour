import { supabase } from '@/lib/supabase';

// แชทลูกค้า ↔ เอเจนซี (migration 20261217000000)
// อ่านจากตารางตรง ๆ (RLS ให้เห็นเฉพาะห้องของตัวเอง) เขียนผ่าน RPC เท่านั้น

type R<T> = { data: T; error: null } | { data: null; error: string };

export type ChatSide = 'user' | 'agency';

export type Conversation = {
  id: string;
  agency_id: string;
  user_id: string;
  customer_name: string;
  tour_id: string | null;
  last_message_at: string | null;
  last_message: string | null;
  last_sender: ChatSide | null;
  user_unread: number;
  agency_unread: number;
  user_read_at: string | null;
  agency_read_at: string | null;
  agencies: { id: string; name: string; logo_url: string | null } | null;
};

export type ChatMessage = {
  id: number;
  conversation_id: string;
  sender_role: ChatSide;
  body: string;
  tour_id: string | null;
  created_at: string;
};

export const MESSAGE_MAX = 1000;
const CONV_FIELDS =
  'id, agency_id, user_id, customer_name, tour_id, last_message_at, last_message, last_sender, user_unread, agency_unread, user_read_at, agency_read_at, agencies (id, name, logo_url)';
const MSG_FIELDS = 'id, conversation_id, sender_role, body, tour_id, created_at';

export function chatError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('could not find') || m.includes('schema cache') || m.includes('does not exist'))
    return 'ยังไม่ได้รัน migration แชท (20261217000000)';
  if (m.includes('not_signed_in')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (m.includes('own_agency')) return 'นี่คือเอเจนซีของคุณเอง ตอบลูกค้าได้ที่หลังบ้าน → ข้อความลูกค้า';
  if (m.includes('agency_not_available')) return 'เอเจนซีนี้ยังรับข้อความไม่ได้';
  if (m.includes('conversation_not_found')) return 'ไม่พบห้องแชทนี้';
  if (m.includes('empty_message')) return 'พิมพ์ข้อความก่อนส่ง';
  if (m.includes('message_too_long')) return `ข้อความยาวเกิน ${MESSAGE_MAX} ตัวอักษร`;
  if (m.includes('rate_limited')) return 'ส่งถี่เกินไป รอสักครู่แล้วลองใหม่';
  if (m.includes('network') || m.includes('fetch')) return 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
  return 'ทำรายการไม่สำเร็จ กรุณาลองใหม่';
}

export async function startConversation(agencyId: string, tourId?: string): Promise<R<string>> {
  const { data, error } = await supabase.rpc('start_conversation', { p_agency: agencyId, p_tour: tourId ?? null });
  if (error) return { data: null, error: chatError(error.message) };
  return { data: data as string, error: null };
}

export async function getConversation(id: string): Promise<R<Conversation | null>> {
  const { data, error } = await supabase.from('conversations').select(CONV_FIELDS).eq('id', id).maybeSingle();
  if (error) return { data: null, error: chatError(error.message) };
  return { data: (data as unknown as Conversation | null) ?? null, error: null };
}

/** ห้องแชทของฉัน: side 'user' = ที่ฉันคุยกับเอเจนซี, 'agency' = ลูกค้าที่ทักเอเจนซีของฉัน */
export async function listConversations(side: ChatSide, opts: { userId?: string; agencyId?: string }): Promise<R<Conversation[]>> {
  let q = supabase
    .from('conversations')
    .select(CONV_FIELDS)
    .not('last_message_at', 'is', null)
    .order('last_message_at', { ascending: false })
    .limit(100);
  if (side === 'user' && opts.userId) q = q.eq('user_id', opts.userId);
  if (side === 'agency' && opts.agencyId) q = q.eq('agency_id', opts.agencyId);
  const { data, error } = await q;
  if (error) return { data: null, error: chatError(error.message) };
  return { data: (data ?? []) as unknown as Conversation[], error: null };
}

/** ข้อความล่าสุดก่อน (ใช้กับ FlatList แบบ inverted); before = โหลดเก่ากว่า id นี้ */
export async function listMessages(conversationId: string, before?: number, limit = 40): Promise<R<ChatMessage[]>> {
  let q = supabase
    .from('messages')
    .select(MSG_FIELDS)
    .eq('conversation_id', conversationId)
    .order('id', { ascending: false })
    .limit(limit);
  if (before) q = q.lt('id', before);
  const { data, error } = await q;
  if (error) return { data: null, error: chatError(error.message) };
  return { data: (data ?? []) as ChatMessage[], error: null };
}

export async function sendMessage(
  conversationId: string,
  body: string,
  tourId?: string | null,
): Promise<R<{ id: number; created_at: string }>> {
  const { data, error } = await supabase.rpc('send_message', {
    p_conversation: conversationId,
    p_body: body,
    p_tour: tourId ?? null,
  });
  if (error) return { data: null, error: chatError(error.message) };
  return { data: data as { id: number; created_at: string }, error: null };
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await supabase.rpc('mark_conversation_read', { p_conversation: conversationId });
}

/** จำนวนห้องที่มีข้อความยังไม่อ่าน (ฝั่งที่ระบุ) */
export async function unreadChatCount(side: ChatSide, opts: { userId?: string; agencyId?: string }): Promise<number> {
  let q = supabase.from('conversations').select('id', { count: 'exact', head: true });
  if (side === 'user') q = q.eq('user_id', opts.userId ?? '').gt('user_unread', 0);
  else q = q.eq('agency_id', opts.agencyId ?? '').gt('agency_unread', 0);
  const { count, error } = await q;
  return error ? 0 : (count ?? 0);
}

/**
 * ฟังข้อความใหม่และสถานะอ่านแล้วของห้องนี้แบบเรียลไทม์
 * คืนฟังก์ชันเลิกฟัง (ถ้า Realtime ใช้ไม่ได้ หน้าแชทยังดึงซ้ำเป็นระยะอยู่)
 */
export function subscribeConversation(
  conversationId: string,
  handlers: { onMessage: (m: ChatMessage) => void; onConversation: (c: Partial<Conversation>) => void },
): () => void {
  const channel = supabase
    .channel(`chat:${conversationId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
      (payload) => handlers.onMessage(payload.new as ChatMessage),
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'conversations', filter: `id=eq.${conversationId}` },
      (payload) => handlers.onConversation(payload.new as Partial<Conversation>),
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

/** ข้อความชวนคุยสำหรับลูกค้า (ตอนห้องยังว่าง) */
export const CUSTOMER_STARTERS = [
  'รอบนี้ยังมีที่ว่างไหม',
  'พาเด็กเล็กไปด้วยได้ไหม',
  'มีรถรับส่งจากที่พักไหม',
  'ต้องเตรียมอะไรไปบ้าง',
];

/** ข้อความตอบเร็วสำหรับเอเจนซี */
export const AGENCY_QUICK_REPLIES = [
  'สวัสดี ยินดีให้บริการ',
  'รอบนี้ยังมีที่ว่าง จองในแอปได้เลย',
  'รบกวนแจ้งวันเดินทางและจำนวนคน',
  'ขอบคุณที่ใช้บริการ TourDee',
];
