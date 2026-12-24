import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabBarSpace } from '@/components/app-tabs';
import { Icon, type IconName } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { PushPrompt } from '@/components/push-prompt';
import { TierCard } from '@/components/tier-card';
import { useMembership } from '@/hooks/use-membership';
import { useUnreadChats } from '@/hooks/use-unread-chats';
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
  const unreadChats = useUnreadChats('user');
  const { data: membership } = useMembership();
  const today = todayIso();
  const upcoming = bookings.filter((b) => b.status !== 'ยกเลิก' && b.departure >= today).length;
  const stampCount = bookings.filter((b) => b.status === 'ชำระแล้ว' && b.checkedInAt).length;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: bottomSpace }]}>
        <Text style={styles.h1} accessibilityRole="header">
          บัญชี
        </Text>

        <View style={styles.hero}>
          <View style={styles.avatar}>
            <Icon name="user" size={26} color={C.marigold} filled />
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

        {membership && <TierCard m={membership} compact onPress={() => router.push('/membership')} />}

        {configured && user && (
          <View style={styles.quick}>
            <QuickTile icon="user" label="ชวนเพื่อน" onPress={() => router.push('/invite')} />
            <QuickTile icon="gift" label="บัตรของขวัญ" onPress={() => router.push('/gifts')} />
            <QuickTile icon="star" label="สิทธิ์สมาชิก" onPress={() => router.push('/membership')} />
          </View>
        )}

        {!user && (
          <PrimaryButton
            title={configured ? 'เข้าสู่ระบบ / สมัครสมาชิก' : 'เข้าสู่ระบบ (ยังไม่ได้ตั้งค่า Supabase)'}
            variant="primary"
            arrow={configured}
            disabled={!configured}
            onPress={() => router.push('/login')}
          />
        )}

        <PushPrompt />

        <Text style={styles.groupTitle}>การเดินทาง</Text>
        <View style={styles.menu}>
          <MenuRow
            icon="suitcase"
            label="ทริปของฉัน"
            value={upcoming > 0 ? `กำลังจะไป ${upcoming}` : undefined}
            onPress={() => router.navigate('/trips')}
          />
          {(user || !configured) && (
            <MenuRow
              icon="compass"
              label="พาสปอร์ตนักเดินทาง"
              value={stampCount > 0 ? `${stampCount} แสตมป์` : undefined}
              onPress={() => router.push('/passport')}
            />
          )}
          {configured && user && (
            <MenuRow
              icon="chat"
              label="แชทกับเอเจนซี"
              badge={unreadChats}
              onPress={() => router.push('/chats')}
            />
          )}
          {configured && user && (
            <MenuRow icon="bell" label="แจ้งเตือน" badge={unread} onPress={() => router.push('/notifications')} />
          )}
          <MenuRow
            icon="heart"
            label="ทัวร์ที่บันทึกไว้"
            value={favorites.length > 0 ? `${favorites.length} ทัวร์` : undefined}
            onPress={() => router.navigate({ pathname: '/explore', params: { saved: '1' } })}
            last
          />
        </View>

        <Text style={styles.groupTitle}>ตั้งค่า</Text>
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
                  <Icon name={o.icon} size={18} color={active ? C.text : C.muted} />
                  <Text style={[styles.segText, active && styles.segTextActive]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.statLabel}>
            {mode === 'system' ? `ตอนนี้เครื่องใช้โหมด${scheme === 'dark' ? 'มืด' : 'สว่าง'}` : 'แอปจะใช้ธีมนี้เสมอ ไม่ว่าเครื่องตั้งไว้แบบไหน'}
          </Text>
        </View>

        <Text style={styles.groupTitle}>อื่น ๆ</Text>
        <View style={styles.menu}>
          {isAdmin && <MenuRow icon="lock" label="หลังบ้าน (ผู้ดูแลแพลตฟอร์ม)" onPress={() => router.push(ADMIN)} />}
          {agency ? (
            <MenuRow icon="lock" label={`หลังบ้านเอเจนซี · ${agency.name}`} onPress={() => router.push(ADMIN)} />
          ) : (
            <MenuRow icon="compass" label="เปิดร้านเอเจนซีกับ TourDee" onPress={() => router.push('/agency-apply')} />
          )}
          <MenuRow icon="phone" label="ติดต่อเรา" value="เร็ว ๆ นี้" />
          <MenuRow icon="pin" label="เวอร์ชันแอป" value={Constants.expoConfig?.version ?? '-'} last />
        </View>

        {user && <PrimaryButton title="ออกจากระบบ" variant="muted" onPress={signOut} />}
      </ScrollView>
    </View>
  );
}

function QuickTile(props: { icon: IconName; label: string; onPress: () => void }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => [styles.quickTile, pressed && styles.pressed]}>
      <Icon name={props.icon} size={22} color={C.text} strokeWidth={2} />
      <Text style={styles.quickText} numberOfLines={1}>
        {props.label}
      </Text>
    </Pressable>
  );
}

function MenuRow(props: {
  icon: IconName;
  label: string;
  value?: string;
  badge?: number;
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
      {!!props.badge && props.badge > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{props.badge > 9 ? '9+' : props.badge}</Text>
        </View>
      )}
      {props.onPress && <Icon name="chevron" size={20} color={C.muted} strokeWidth={2} />}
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
    gap: 12,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontFamily: Font.displaySemi,
    fontSize: 18,
    lineHeight: 26,
    color: C.text,
  },
  heroSub: {
    fontFamily: Font.regular,
    fontSize: 13,
    lineHeight: 20,
    color: C.muted,
  },
  quick: { flexDirection: 'row', gap: 8 },
  quickTile: {
    flex: 1,
    height: 72,
    borderRadius: 16,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  quickText: { fontFamily: Font.medium, fontSize: 13, color: C.text },
  groupTitle: {
    fontFamily: Font.semi,
    fontSize: 13,
    color: C.muted,
    marginBottom: -8,
    marginLeft: 4,
  },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: C.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: Font.bold, fontSize: 12, color: C.bg },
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
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.text,
  },
  segText: {
    fontFamily: Font.medium,
    fontSize: 14,
    color: C.muted,
  },
  segTextActive: {
    fontFamily: Font.semi,
    color: C.text,
  },
  menu: {
    borderRadius: 16,
    backgroundColor: C.surface,
    paddingHorizontal: 16,
  },
  row: {
    minHeight: 56,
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
    borderRadius: 12,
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

  pressed: {
    opacity: 0.6,
  },
}));
