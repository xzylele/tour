import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getMyMembership, type Membership } from '@/lib/membership';
import { supabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/store/auth';

/** ระดับสมาชิกของผู้ใช้ปัจจุบัน โหลดใหม่ทุกครั้งที่กลับมาหน้านี้ (data null = ยังไม่โหลด/ไม่ได้ล็อกอิน) */
export function useMembership(): { data: Membership | null; error: string | null } {
  const { user } = useAuth();
  const userId = user?.id;
  const [state, setState] = useState<{ user: string; data: Membership | null; error: string | null } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!supabaseConfigured || !userId) return;
      let cancelled = false;
      getMyMembership().then((res) => {
        if (!cancelled) setState({ user: userId, data: res.data, error: res.error });
      });
      return () => {
        cancelled = true;
      };
    }, [userId]),
  );

  return state && state.user === userId ? { data: state.data, error: state.error } : { data: null, error: null };
}
