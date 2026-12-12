import { Tabs, TabList, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { HOME } from '@/constants/routes';
import { Font, TabBarHeight } from '@/constants/theme';
import { makeStyles, useColors } from '@/theme/theme-provider';

// แถบเมนูแบบแคปซูลสีดำลอยด้านล่าง (ใช้ได้ทั้ง iOS, Android และเว็บ)
export default function AppTabs() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 16);

  return (
    <Tabs style={styles.root}>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <View style={StyleSheet.flatten([styles.bar, { bottom }])}>
          <TabTrigger name="index" href={HOME} asChild>
            <TabButton icon="home" label="หน้าแรก" />
          </TabTrigger>
          <TabTrigger name="explore" href="/explore" asChild>
            <TabButton icon="search" label="ค้นหา" />
          </TabTrigger>
          <TabTrigger name="trips" href="/trips" asChild>
            <TabButton icon="suitcase" label="ทริปของฉัน" />
          </TabTrigger>
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton icon="user" label="บัญชี" />
          </TabTrigger>
        </View>
      </TabList>
    </Tabs>
  );
}

/** ระยะเว้นด้านล่างของเนื้อหาในแท็บ เพื่อไม่ให้ถูกแถบเมนูบัง */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, 16) + TabBarHeight + 20;
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref' | 'children'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & { icon: IconName; label: string };

function TabButton({ isFocused, icon, label, ...props }: TabButtonProps) {
  const styles = useStyles();
  const C = useColors();
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={({ pressed }) => [
        isFocused ? styles.active : styles.inactive,
        pressed && styles.pressed,
      ]}>
      <Icon name={icon} size={isFocused ? 20 : 22} color={isFocused ? C.onLime : C.mutedOnInk} filled={isFocused} />
      {isFocused && <Text style={styles.label}>{label}</Text>}
    </Pressable>
  );
}

const useStyles = makeStyles((C) => StyleSheet.create({
  root: {
    flex: 1,
  },
  slot: {
    flex: 1,
  },
  bar: {
    position: 'absolute',
    left: 20,
    right: 20,
    maxWidth: 420,
    alignSelf: 'center',
    height: TabBarHeight,
    borderRadius: TabBarHeight / 2,
    backgroundColor: C.elevated,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  active: {
    height: 48,
    paddingLeft: 14,
    paddingRight: 18,
    borderRadius: 24,
    backgroundColor: C.lime,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inactive: {
    width: 52,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: Font.bold,
    fontSize: 14,
    color: C.onLime,
  },
  pressed: {
    opacity: 0.75,
  },
}));