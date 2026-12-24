import {
  IBMPlexSansThaiLooped_400Regular,
  IBMPlexSansThaiLooped_500Medium,
  IBMPlexSansThaiLooped_600SemiBold,
  IBMPlexSansThaiLooped_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-thai-looped';
import { Anuphan_600SemiBold, Anuphan_700Bold } from '@expo-google-fonts/anuphan';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { useEffect } from 'react';
import { Platform } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { refreshPushToken } from '@/lib/notifications';
import { AuthProvider, useAuth } from '@/store/auth';
import { BookingsProvider } from '@/store/bookings';
import { ToursProvider } from '@/store/tours';
import { AppThemeProvider, useAppTheme } from '@/theme/theme-provider';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Anuphan_600SemiBold,
    Anuphan_700Bold,
    IBMPlexSansThaiLooped_400Regular,
    IBMPlexSansThaiLooped_500Medium,
    IBMPlexSansThaiLooped_600SemiBold,
    IBMPlexSansThaiLooped_700Bold,
  });

  // รอฟอนต์ก่อน (splash screen ยังแสดงอยู่) ถ้าโหลดไม่ได้ก็ใช้ฟอนต์ระบบแทน
  if (!fontsLoaded && !fontError) return null;

  return (
    <AppThemeProvider>
      <ToursProvider>
        <AuthProvider>
          <BookingsProvider>
            <RootStack />
            <NotificationObserver />
          </BookingsProvider>
        </AuthProvider>
      </ToursProvider>
    </AppThemeProvider>
  );
}

function RootStack() {
  const { scheme, colors: C } = useAppTheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, background: C.bg, card: C.bg, text: C.text, primary: C.text, border: C.track },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <AnimatedSplashOverlay />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="tour/[id]" />
        <Stack.Screen name="book/[id]" />
        <Stack.Screen name="login" options={{ presentation: 'modal' }} />
        <Stack.Screen name="forgot-password" options={{ presentation: 'modal' }} />
        <Stack.Screen name="agency-apply" />
        <Stack.Screen name="ticket/[id]" />
        <Stack.Screen name="cancel/[id]" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="compare" />
        <Stack.Screen name="chats" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="travellers/[id]" />
        <Stack.Screen name="invite" />
        <Stack.Screen name="membership" />
        <Stack.Screen name="passport" />
        <Stack.Screen name="gifts/index" />
        <Stack.Screen name="gifts/new" />
        <Stack.Screen name="gifts/[id]" />
      </Stack>
    </ThemeProvider>
  );
}

/** แตะแจ้งเตือน → เปิดหน้าที่เกี่ยวข้อง (เช่น ตั๋ว) และลงทะเบียนเครื่องใหม่ทุกครั้งที่เข้าสู่ระบบ */
function NotificationObserver() {
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const url = response?.notification.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) router.push(url as Href);
      if (response) Notifications.clearLastNotificationResponse();
    };
    // แอปถูกเปิดจากการแตะแจ้งเตือน (ตอนแอปปิดอยู่)
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (userId && Platform.OS !== 'web') refreshPushToken();
  }, [userId]);

  return null;
}
