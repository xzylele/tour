import { useEffect, useState } from 'react';

import { listBookingAddons, type BookingAddon } from '@/lib/addons';
import { supabaseConfigured } from '@/lib/supabase';

/** บริการเสริมที่ซื้อในการจองนี้ (ราคา ณ ตอนจอง) */
export function useBookingAddons(bookingId: string | undefined): BookingAddon[] {
  const [state, setState] = useState<{ id: string; list: BookingAddon[] } | null>(null);

  useEffect(() => {
    if (!supabaseConfigured || !bookingId) return;
    let cancelled = false;
    listBookingAddons([bookingId]).then((map) => {
      if (!cancelled) setState({ id: bookingId, list: map[bookingId] ?? [] });
    });
    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  return state && state.id === bookingId ? state.list : [];
}
