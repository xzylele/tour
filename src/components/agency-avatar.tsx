import { StyleSheet, Text, View } from 'react-native';

import { Font } from '@/constants/theme';
import { agencyColor, agencyInitials } from '@/lib/agencies';

/** รูปโปรไฟล์เอเจนซีแบบตัวอักษรย่อ (ยังไม่มีระบบอัปโหลดโลโก้) */
export function AgencyAvatar({ id, name, size = 56 }: { id: string; name: string; size?: number }) {
  const initials = agencyInitials(name);
  return (
    <View
      accessible={false}
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: agencyColor(id) },
      ]}>
      <Text style={[styles.text, { fontSize: size * (initials.length > 1 ? 0.34 : 0.42) }]}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  text: { fontFamily: Font.display, color: '#FFFFFF' },
});
