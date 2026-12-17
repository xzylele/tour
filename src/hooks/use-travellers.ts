import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { supabaseConfigured } from '@/lib/supabase';
import { listTravellers, type Traveller } from '@/lib/travellers';

/** รายชื่อผู้เดินทางของการจอง (null = ยังไม่โหลด) โหลดใหม่ทุกครั้งที่กลับมาหน้านี้ */
export function useTravellers(bookingId: string | undefined): Traveller[] | null {
  const [state, setState] = useState<{ id: string; list: Traveller[] } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!supabaseConfigured || !bookingId) return;
      let cancelled = false;
      listTravellers([bookingId]).then((res) => {
        if (!cancelled && res.data) setState({ id: bookingId, list: res.data });
      });
      return () => {
        cancelled = true;
      };
    }, [bookingId]),
  );

  return state && state.id === bookingId ? state.list : null;
}
