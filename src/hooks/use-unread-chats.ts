import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { unreadChatCount, type ChatSide } from '@/lib/chat';
import { useAuth } from '@/store/auth';

/** จำนวนห้องแชทที่มีข้อความยังไม่อ่าน (โหลดใหม่ทุกครั้งที่กลับมาหน้านี้) */
export function useUnreadChats(side: ChatSide): number {
  const { configured, user, agency } = useAuth();
  const userId = user?.id;
  const agencyId = agency?.id;
  const key = side === 'user' ? userId : agencyId;
  const [count, setCount] = useState<{ key: string; n: number } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!configured || !key) return;
      let cancelled = false;
      unreadChatCount(side, { userId, agencyId }).then((n) => {
        if (!cancelled) setCount({ key, n });
      });
      return () => {
        cancelled = true;
      };
    }, [configured, key, side, userId, agencyId]),
  );

  return count && count.key === key ? count.n : 0;
}
