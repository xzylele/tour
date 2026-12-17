import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { AdminScreen } from '@/components/admin-ui';
import { ChatList } from '@/components/chat-list';
import { PrimaryButton } from '@/components/primary-button';
import { HOME } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { useAuth } from '@/store/auth';
import { makeStyles } from '@/theme/theme-provider';

// แชทของลูกค้ากับเอเจนซีต่าง ๆ
export default function ChatsScreen() {
  const styles = useStyles();
  const { configured, user } = useAuth();

  if (!configured || !user) {
    return (
      <AdminScreen title="แชท" backTo={HOME}>
        <Text style={styles.muted}>เข้าสู่ระบบเพื่อคุยกับเอเจนซีทัวร์</Text>
        <PrimaryButton title="เข้าสู่ระบบ" onPress={() => router.push('/login')} />
      </AdminScreen>
    );
  }

  return (
    <AdminScreen title="แชท" subtitle="คุยกับเอเจนซีทัวร์" backTo={HOME}>
      <ChatList side="user" userId={user.id} />
    </AdminScreen>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    muted: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.muted },
  }),
);
