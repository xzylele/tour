import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabBarSpace } from '@/components/app-tabs';
import { Icon, type IconName } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { PushPrompt } from '@/components/push-prompt';
import { useUnreadNotifications } from '@/hooks/use-unread-notifications';
import { ADMIN } from '@/constants/routes';
import { Font, MaxContentWidth } from '@/constants/theme';
import { makeStyles, useAppTheme, useColors, type ThemeMode } from '@/theme/theme-provider';
import { useAuth } from '@/store/auth';
import { useBookings } from '@/store/bookings';
import { todayIso } from '@/lib/format';

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: IconName }[] = [
  { id: 'system', label: 'ตามเครื่อง', icon: 'phone' },
  { id: 'light', label: 'สว่าง', icon: 'sun' },
  { id: 'dark', label: 'มืด', icon: 'moon' },
];

export default function ProfileScreen() {
  const styles = useStyles();
  const C = useColors();
  const { mode, setMode, scheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const bottomSpace = useTabBarSpace();
  const { bookings, favorites, syncing } = useBookings();
  const { configured, user, signOut, isAdmin, agency } = useAuth();
  const unread = useUnreadNotifications();
  const today = todayIso();
  const upcoming = bookings.filter((b) => b.status !== 'ยกเลิก' && b.departure >= today).length;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: bottomSpace }]}>
        <Text style={styles.h1} accessibilityRole="header">
          บัญชี
        </Text>

        <View style={styles.hero}>
          <View style={styles.avatar}>
            <Icon name="user" size={28} color={C.onLime} filled />
          </View>
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>
              {user ? (user.email ?? 'สมาชิก') : 'ผู้เยี่ยมชม'}
            </Text>
            <Text style={styles.heroSub}>
              {user
                ? syncing
                  ? 'กำลังโหลดข้อมูลของคุณ…'
                  : 'ข้อมูลการจองถูกบันทึกบนคลาวด์แล้ว'
                : 'เข้าสู่ระบบเพื่อเก็บประวัติการจองไว้ทุกเครื่อง'}
            </Text>
          </View>
        </View>

        <View style={styles.stats}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`ทริปที่กำลังจะถึง ${upcoming} ทริป`}
            onPress={() => router.navigate('/trips')}
            style={({ pressed }) => [styles.stat, pressed && styles.pressed]}>
            <Text style={styles.statValue}>{upcoming}</Text>
            <Text style={styles.statLabel}>ทริปที่กำลังจะถึง →</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`ดูทัวร์ที่บันทึกไว้ ${favorites.length} ทัวร์`}
            onPress={() => router.navigate({ pathname: '/explore', params: { saved: '1' } })}
            style={({ pressed }) => [styles.stat, pressed && styles.pressed]}>
            <Text style={styles.statValue}>{favorites.length}</Text>
            <Text style={styles.statLabel}>♥ ทัวร์ที่บันทึกไว้ →</Text>
          </Pressable>
        </View>

        {user ? (
          <PrimaryButton title="ออกจากระบบ" variant="muted" onPress={signOut} />
        ) : (
          <PrimaryButton
            title={configured ? 'เข้าสู่ระบบ / สมัครสมาชิก' : 'เข้าสู่ระบบ (ยังไม่ได้ตั้งค่า Supabase)'}
            variant="ink"
            arrow={configured}
            disabled={!configured}
            onPress={() => router.push('/login')}
          />
        )}

        <View style={styles.themeCard}>
          <Text style={styles.themeTitle}>ธีมแอป</Text>
          <View style={styles.segment} accessibilityRole="radiogroup">
            {THEME_OPTIONS.map((o) => {
              const active = o.id === mode;
              return (
                <Pressable
                  key={o.id}
                  accessibilityRole="radio"
                  accessibilityLabel={`ธีม${o.label}`}
                  accessibilityState={{ checked: active }}
                  onPress={() => setMode(o.id)}
                  style={[styles.segBtn, active && styles.segBtnActive]}>
                  <Icon name={o.icon} size={18} color={active ? C.selectedFg : C.muted} />
                  <Text style={[styles.segText, active && styles.segTextActive]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.statLabel}>
            {mode === 'system' ? `ตอนนี้เครื่องใช้โหมด${scheme === 'dark' ? 'มืด' : 'สว่าง'}` : 'แอปจะใช้ธีมนี้เสมอ ไม่ว่าเครื่องตั้งไว้แบบไหน'}
          </Text>
        </View>

        <PushPrompt />

        <View style={styles.menu}>
          {isAdmin && <MenuRow icon="lock" label="หลังบ้าน (ผู้ดูแลแพลตฟอร์ม)" onPress={() => router.push(ADMIN)} />}
          {agency ? (
            <MenuRow icon="lock" label={`หลังบ้านเอเจนซี · ${agency.name}`} onPress={() => router.push(ADMIN)} />
          ) : (
            <MenuRow icon="compass" label="ขายทัวร์กับ TourDee (สำหรับเอเจนซี)" onPress={() => router.push('/agency-apply')} />
          )}
          <MenuRow icon="suitcase" label="ทริปของฉัน" onPress={() => router.navigate('/trips')} />
          {configured && user && (
            <MenuRow
              icon="bell"
              label="แจ้งเตือน"
              value={unread > 0 ? `ใหม่ ${unread}` : undefined}
              onPress={() => router.push('/notifications')}
            />
          )}
          <MenuRow
            icon="heart"
            label="ทัวร์ที่บันทึกไว้"
            value={favorites.length > 0 ? `${favorites.length} ทัวร์` : undefined}
            onPress={() => router.navigate({ pathname: '/explore', params: { saved: '1' } })}
          />
          <MenuRow icon="compass" label="ติดต่อเรา" value="เร็ว ๆ นี้" />
          <MenuRow icon="pin" label="เวอร์ชันแอป" value={Constants.expoConfig?.version ?? '-'} last />
        </View>
      </ScrollView>
    </View>
  );
}

function MenuRow(props: {
  icon: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
  last?: boolean;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <Pressable
      accessibilityRole={props.onPress ? 'button' : undefined}
      disabled={!props.onPress}
      onPress={props.onPress}
      style={({ pressed }) => [styles.row, !props.last && styles.rowBorder, pressed && styles.pressed]}>
      <View style={styles.rowIcon}>
        <Icon name={props.icon} size={18} color={C.text} />
      </View>
      <Text style={styles.rowLabel}>{props.label}</Text>
      {props.value && <Text style={styles.rowValue}>{props.value}</Text>}
      {props.onPress && (
        <View style={styles.chevron}>
          <Icon name="arrowRight" size={16} color={C.onLime} strokeWidth={2.2} />
        </View>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((C) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 16,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  h1: {
    fontFamily: Font.display,
    fontSize: 30,
    lineHeight: 42,
    color: C.text,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 28,
    backgroundColor: C.elevated,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: C.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontFamily: Font.displaySemi,
    fontSize: 18,
    lineHeight: 26,
    color: C.onElevated,
  },
  heroSub: {
    fontFamily: Font.regular,
    fontSize: 13,
    lineHeight: 20,
    color: C.mutedOnInk,
  },
  stats: {
    flexDirection: 'row',
    gap: 10,
  },
  stat: {
    flex: 1,
    borderRadius: 24,
    backgroundColor: C.surface,
    padding: 16,
  },
  statValue: {
    fontFamily: Font.display,
    fontSize: 28,
    lineHeight: 38,
    color: C.text,
  },
  statLabel: {
    fontFamily: Font.regular,
    fontSize: 13,
    color: C.muted,
  },
  themeCard: {
    borderRadius: 24,
    backgroundColor: C.surface,
    padding: 16,
    gap: 10,
  },
  themeTitle: {
    fontFamily: Font.displaySemi,
    fontSize: 16,
    lineHeight: 24,
    color: C.text,
  },
  segment: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 26,
    backgroundColor: C.surfaceMuted,
  },
  segBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segBtnActive: {
    backgroundColor: C.selectedBg,
  },
  segText: {
    fontFamily: Font.medium,
    fontSize: 14,
    color: C.muted,
  },
  segTextActive: {
    fontFamily: Font.semi,
    color: C.selectedFg,
  },
  menu: {
    borderRadius: 24,
    backgroundColor: C.surface,
    paddingHorizontal: 16,
  },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.track,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    flex: 1,
    fontFamily: Font.medium,
    fontSize: 15,
    color: C.text,
  },
  rowValue: {
    fontFamily: Font.regular,
    fontSize: 13,
    color: C.muted,
  },
  chevron: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
}));
