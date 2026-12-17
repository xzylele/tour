import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Font } from '@/constants/theme';
import { agencyColor, agencyInitials } from '@/lib/agencies';

/** รูปโปรไฟล์เอเจนซี: โลโก้ที่อัปโหลด ถ้าไม่มี (หรือโหลดไม่ได้) ใช้วงกลมตัวอักษรย่อ */
export function AgencyAvatar({
  id,
  name,
  size = 56,
  logoUrl,
}: {
  id: string;
  name: string;
  size?: number;
  logoUrl?: string | null;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const circle = { width: size, height: size, borderRadius: size / 2 };

  if (logoUrl && failed !== logoUrl) {
    return (
      <Image
        accessible={false}
        source={{ uri: logoUrl }}
        style={[styles.logo, circle]}
        contentFit="cover"
        transition={150}
        onError={() => setFailed(logoUrl)}
      />
    );
  }

  const initials = agencyInitials(name);
  return (
    <View accessible={false} style={[styles.circle, circle, { backgroundColor: agencyColor(id) }]}>
      <Text style={[styles.text, { fontSize: size * (initials.length > 1 ? 0.34 : 0.42) }]}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  // พื้นขาวรองโลโก้ที่เป็นไฟล์โปร่งใส
  logo: { backgroundColor: '#FFFFFF' },
  text: { fontFamily: Font.display, color: '#FFFFFF' },
});