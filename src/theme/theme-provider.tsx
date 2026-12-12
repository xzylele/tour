import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { Palettes, type Palette, type Scheme } from '@/constants/theme';

/** system = ตามการตั้งค่าของเครื่อง */
export type ThemeMode = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'tourdee.themeMode';

type ThemeContextValue = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  scheme: Scheme;
  colors: Palette;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const noopSubscribe = () => () => {};

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  // เว็บ: หน้าแรกถูก render บนเซิร์ฟเวอร์ (ธีมสว่าง) จึงรอให้ hydrate เสร็จก่อนค่อยเปลี่ยนธีม
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);

  // โหลดโหมดที่ผู้ใช้เลือกไว้ครั้งก่อน
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') setModeState(saved);
      })
      .catch(() => {});
  }, []);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  };

  const wanted: Scheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
  const scheme: Scheme = hydrated ? wanted : 'light';

  return (
    <ThemeContext.Provider value={{ mode, setMode, scheme, colors: Palettes[scheme] }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useAppTheme must be used inside <AppThemeProvider>');
  return ctx;
}

export function useColors(): Palette {
  return useAppTheme().colors;
}

/**
 * สร้าง hook สำหรับ StyleSheet ที่เปลี่ยนตามโหมด
 *   const useStyles = makeStyles((C) => StyleSheet.create({ ... }));
 *   const styles = useStyles();
 */
export function makeStyles<T>(factory: (C: Palette) => T) {
  const cache: Partial<Record<Scheme, T>> = {};
  return function useStyles(): T {
    const { scheme } = useAppTheme();
    return (cache[scheme] ??= factory(Palettes[scheme]));
  };
}
