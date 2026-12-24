import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase, supabaseConfigured } from '@/lib/supabase';

// แจ้งเตือน: ฐานข้อมูลสร้างรายการในตาราง notifications เอง (trigger ตอนจอง/ชำระ/คืนเงิน, cron เตือนก่อนเดินทาง)
// แอปมีหน้าที่ 1) แสดงกล่องแจ้งเตือน 2) ลงทะเบียน Expo push token ของเครื่อง
// การส่ง push/อีเมลจริงทำโดย Edge Function send-notifications

type R<T> = { data: T; error: null } | { data: null; error: string };

export type AppNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  created_at: string;
  read_at: string | null;
};

export const PUSH_CHANNEL = 'default';

if (Platform.OS !== 'web') {
  // แสดงแจ้งเตือนแม้เปิดแอปอยู่
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

const projectId: string | undefined =
  Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;

/** เหตุผลที่เครื่องนี้รับ push ไม่ได้ (null = รับได้) */
export function pushUnavailableReason(): string | null {
  if (Platform.OS === 'web') return 'เว็บยังไม่รองรับการแจ้งเตือนแบบ push (ดูได้ในกล่องแจ้งเตือน)';
  if (Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient)
    return 'Expo Go บน Android รับ push ไม่ได้ ต้องใช้ development build';
  if (!projectId) return 'แอปยังไม่ได้ผูกกับ EAS (ต้องรัน eas init เพื่อให้มี projectId)';
  if (!supabaseConfigured) return 'ยังไม่ได้เชื่อมต่อฐานข้อมูล';
  return null;
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(PUSH_CHANNEL, {
    name: 'การจองและการเดินทาง',
    importance: AndroidImportance.HIGH,
    lightColor: '#D4330F',
  });
}

/** สถานะสิทธิ์ปัจจุบัน (ไม่ถามผู้ใช้) */
export async function pushPermission(): Promise<'granted' | 'denied' | 'undetermined' | 'unavailable'> {
  if (pushUnavailableReason()) return 'unavailable';
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'unavailable';
  }
}

async function registerToken(): Promise<R<true>> {
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes('could not find') || m.includes('schema cache'))
        return { data: null, error: 'ยังไม่ได้รัน migration แจ้งเตือน (20261213020000)' };
      return { data: null, error: 'บันทึกเครื่องนี้ไม่สำเร็จ กรุณาลองใหม่' };
    }
    return { data: true, error: null };
  } catch {
    return { data: null, error: 'ขอ push token ไม่สำเร็จ (เครื่องจำลองรับ push ไม่ได้ ต้องใช้เครื่องจริง)' };
  }
}

/** ขอสิทธิ์และลงทะเบียนเครื่อง (เรียกเมื่อผู้ใช้กดเปิดการแจ้งเตือน) */
export async function enablePush(): Promise<R<true>> {
  const reason = pushUnavailableReason();
  if (reason) return { data: null, error: reason };
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  const p = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!p.granted) return { data: null, error: 'ไม่ได้อนุญาตการแจ้งเตือน เปิดได้ในการตั้งค่าของเครื่อง' };
  return registerToken();
}

/** ลงทะเบียนซ้ำแบบเงียบ ๆ เมื่อเข้าสู่ระบบ (token อาจเปลี่ยน หรือเครื่องเปลี่ยนบัญชี) ไม่ถามสิทธิ์ */
export async function refreshPushToken(): Promise<void> {
  if ((await pushPermission()) !== 'granted') return;
  await ensureChannel();
  await registerToken();
}

/** ออกจากระบบ: เลิกส่ง push ของบัญชีนี้มาเครื่องนี้ */
export async function unregisterPush(): Promise<void> {
  if (pushUnavailableReason() || (await pushPermission()) !== 'granted') return;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await supabase.rpc('unregister_push_token', { p_token: token });
  } catch {
    // ไม่เป็นไร token จะถูกย้ายเมื่อมีบัญชีอื่นลงทะเบียนเครื่องนี้
  }
}

export async function listNotifications(limit = 50): Promise<R<AppNotification[]>> {
  const { data, error } = await supabase
    .from('notifications')
    .select('id, kind, title, body, url, created_at, read_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    const m = error.message.toLowerCase();
    return {
      data: null,
      error:
        m.includes('does not exist') || m.includes('schema cache')
          ? 'ยังไม่ได้รัน migration แจ้งเตือน (20261213020000)'
          : 'โหลดแจ้งเตือนไม่สำเร็จ',
    };
  }
  return { data: (data ?? []) as AppNotification[], error: null };
}

export async function unreadNotificationCount(): Promise<number> {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  return error ? 0 : (count ?? 0);
}

export async function markNotificationsRead(ids?: string[]): Promise<void> {
  await supabase.rpc('mark_notifications_read', { p_ids: ids ?? null });
}
