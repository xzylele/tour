import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';

import type { ShareResult } from '@/lib/share-image';

/** เว็บ: แชร์เป็นข้อความ (การจับภาพบนเว็บต้องเพิ่ม html2canvas-pro) เบราว์เซอร์ที่แชร์ไม่ได้ใช้คัดลอกแทน */
export async function shareView(_ref: RefObject<ComponentRef<typeof View> | null>, message: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: message });
      return 'shared';
    } catch (e) {
      // ผู้ใช้ปิดหน้าต่างแชร์เอง ไม่ใช่ข้อผิดพลาด ส่วนกรณีอื่นลองคัดลอกแทน
      if (e instanceof Error && e.name === 'AbortError') return 'shared';
    }
  }
  try {
    await navigator.clipboard.writeText(message);
    return 'copied';
  } catch {
    return 'failed';
  }
}
