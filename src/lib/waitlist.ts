// คิวรอที่นั่ง: รอบที่เต็มแล้ว ลูกค้าเข้าคิวได้ พอมีที่ว่าง ระบบกันที่ไว้ให้คนแรกในคิว 30 นาที แล้วแจ้งเตือน
// กติกาทั้งหมดอยู่ในฐานข้อมูล (migration 20261215010000) แอปแค่เรียกฟังก์ชันและแสดงผล
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';

export type WaitlistEntry = {
  id: string;
  tour_id: string;
  departure: string;
  people: number;
  status: 'waiting' | 'offered';
  offer_expires_at: string | null;
  created_at: string;
  /** ลำดับในคิว (เฉพาะ waiting) */
  queue_position: number | null;
};

type R<T> = { data: T; error: null } | { data: null; error: string };

export const OFFER_MINUTES = 30;

/** ที่กันไว้ให้ยังไม่หมดเวลา */
export function activeOffer(e: WaitlistEntry | undefined, now: number): boolean {
  return !!e && e.status === 'offered' && !!e.offer_expires_at && new Date(e.offer_expires_at).getTime() > now;
}

function waitlistError(message: string): string {
  if (message.includes('seats_available')) return 'รอบนี้ยังมีที่ว่างพอ จองได้เลยไม่ต้องเข้าคิว';
  if (message.includes('invalid_travellers')) return 'จำนวนผู้เดินทางไม่ถูกต้อง';
  if (message.includes('departure_closed')) return 'รอบนี้ปิดรับจองแล้ว';
  if (message.includes('departure_not_found') || message.includes('tour_not_found')) return 'ไม่พบรอบเดินทางนี้';
  if (message.includes('not_authenticated')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (/join_waitlist|leave_waitlist|my_waitlist|schema cache/.test(message))
    return 'ระบบคิวรอยังไม่พร้อม (ยังไม่ได้รัน migration 20261215010000)';
  return 'ทำรายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

export async function joinWaitlist(tourId: string, departure: string, people: number): Promise<R<true>> {
  const { error } = await supabase.rpc('join_waitlist', { p_tour: tourId, p_departure: departure, p_people: people });
  return error ? { data: null, error: waitlistError(error.message) } : { data: true, error: null };
}

export async function leaveWaitlist(id: string): Promise<R<true>> {
  const { error } = await supabase.rpc('leave_waitlist', { p_id: id });
  return error ? { data: null, error: waitlistError(error.message) } : { data: true, error: null };
}

async function fetchMyWaitlist(): Promise<WaitlistEntry[] | null> {
  const { data, error } = await supabase.rpc('my_waitlist');
  if (error) return null;
  return (data ?? []) as WaitlistEntry[];
}

/**
 * คิวรอของฉัน (โหลดใหม่ทุกครั้งที่กลับมาหน้านี้ หรือเรียก reload)
 * available = false: ยังไม่ได้เข้าสู่ระบบ / ไม่ได้ตั้งค่า Supabase / ยังไม่ได้รัน migration
 */
export function useMyWaitlist() {
  const { configured, user } = useAuth();
  const userId = user?.id;
  const [state, setState] = useState<{ user: string; items: WaitlistEntry[] | null } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!configured || !userId) return;
      let cancelled = false;
      fetchMyWaitlist().then((items) => {
        if (!cancelled) setState({ user: userId, items });
      });
      return () => {
        cancelled = true;
      };
    }, [configured, userId]),
  );

  const items = state && state.user === userId ? state.items : null;
  return {
    items: items ?? [],
    available: !!userId && items !== null,
    loaded: !!state && state.user === userId,
    reload: () => {
      if (!configured || !userId) return;
      fetchMyWaitlist().then((next) => setState({ user: userId, items: next }));
    },
  };
}
