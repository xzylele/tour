import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

/** false = ยังไม่ได้ใส่คีย์ใน .env.local แอปจะทำงานแบบเก็บข้อมูลในเครื่องเหมือนเดิม */
export const supabaseConfigured = url.length > 0 && key.length > 0;

// ตอนเว็บ render บนเซิร์ฟเวอร์ไม่มี window / localStorage
const isServer = Platform.OS === 'web' && typeof window === 'undefined';

export const supabase = createClient(url || 'https://placeholder.supabase.co', key || 'placeholder', {
  auth: {
    storage: isServer ? undefined : AsyncStorage,
    autoRefreshToken: !isServer,
    persistSession: !isServer,
    detectSessionInUrl: false,
  },
});

// ต่ออายุ session อัตโนมัติเฉพาะตอนแอปเปิดอยู่ (แนวทางของ Supabase สำหรับ React Native)
if (Platform.OS !== 'web' && supabaseConfigured) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
