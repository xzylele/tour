import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { unreadNotificationCount } from '@/lib/notifications';
import { useAuth } from '@/store/auth';

/** จำนวนแจ้งเตือนที่ยังไม่อ่าน (โหลดใหม่ทุกครั้งที่กลับมาหน้านี้) */
export function useUnreadNotifications(): number {
  const { configured, user } = useAuth();
  const userId = user?.id;
  const [count, setCount] = useState<{ user: string; n: number } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!configured || !userId) return;
      let cancelled = false;
      unreadNotificationCount().then((n) => {
        if (!cancelled) setCount({ user: userId, n });
      });
      return () => {
        cancelled = true;
      };
    }, [configured, userId]),
  );

  return count && count.user === userId ? count.n : 0;
}
