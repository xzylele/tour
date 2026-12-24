import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { Share, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export type ShareResult = 'shared' | 'copied' | 'failed';

/** มือถือ: จับภาพ View เป็น PNG แล้วเปิดหน้าต่างแชร์ของเครื่อง (เว็บใช้ share-image.web.ts) */
export async function shareView(ref: RefObject<ComponentRef<typeof View> | null>, message: string): Promise<ShareResult> {
  try {
    if (ref.current && (await Sharing.isAvailableAsync())) {
      const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'แชร์พาสปอร์ต' });
      return 'shared';
    }
  } catch {
    // จับภาพไม่ได้ ใช้ข้อความแทน
  }
  try {
    await Share.share({ message });
    return 'shared';
  } catch {
    return 'failed';
  }
}
