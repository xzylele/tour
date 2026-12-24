import { Tabs, TabList, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { HOME } from '@/constants/routes';
import { Font, TabBarHeight } from '@/constants/theme';
import { makeStyles, useColors } from '@/theme/theme-provider';

// แถบเมนูล่างเต็มความกว้าง 4 ปุ่ม มีชื่อกำกับทุกปุ่ม (ใช้ได้ทั้ง iOS, Android และเว็บ)
export default function AppTabs() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 8);

  return (
    <Tabs style={styles.root}>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <View style={StyleSheet.flatten([styles.bar, { paddingBottom: bottom }])}>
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
  return Math.max(insets.bottom, 8) + TabBarHeight + 20;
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
      style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
      <View style={[styles.pill, isFocused && styles.pillActive]}>
        <Icon name={icon} size={22} color={isFocused ? C.text : C.muted} strokeWidth={2} />
      </View>
      <Text style={[styles.label, isFocused && styles.labelActive]} numberOfLines={1}>
        {label}
      </Text>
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
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 8,
    backgroundColor: C.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.track,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  tab: {
    flex: 1,
    maxWidth: 120,
    height: TabBarHeight - 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pill: {
    width: 56,
    height: 30,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: C.tintSea,
  },
  label: {
    fontFamily: Font.medium,
    fontSize: 12,
    color: C.muted,
  },
  labelActive: {
    fontFamily: Font.semi,
    color: C.text,
  },
  pressed: {
    opacity: 0.75,
  },
}));