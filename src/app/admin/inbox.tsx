import { StyleSheet, Text } from 'react-native';

import { AdminScreen } from '@/components/admin-ui';
import { ChatList } from '@/components/chat-list';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import { makeStyles } from '@/theme/theme-provider';

// กล่องข้อความลูกค้าของเอเจนซี (ทุกคนในทีมเห็นและตอบได้)
export default function AgencyInbox() {
  const styles = useStyles();
  const scope = useBackOffice();

  if (scope.mode !== 'agency') {
    return (
      <AdminScreen title="ข้อความลูกค้า">
        <Text style={styles.muted}>
          แชทเป็นเรื่องระหว่างลูกค้ากับเอเจนซี ผู้ดูแลแพลตฟอร์มจึงไม่เห็นข้อความ
        </Text>
      </AdminScreen>
    );
  }

  return (
    <AdminScreen title="ข้อความลูกค้า" subtitle={`${scope.agency.name} · ทุกคนในทีมตอบได้`}>
      <ChatList side="agency" agencyId={scope.agencyId} />
    </AdminScreen>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    muted: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.muted },
  }),
);
