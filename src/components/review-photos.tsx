import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Font } from '@/constants/theme';
import { reviewPhotoUrl } from '@/lib/review-photos';
import { makeStyles } from '@/theme/theme-provider';

export type PhotoItem = { path: string; caption?: string };

/** แถวรูปย่อ แตะแล้วเปิดดูเต็มจอ */
export function PhotoStrip({
  photos,
  size = 72,
  label = 'รูปจากรีวิว',
}: {
  photos: PhotoItem[];
  size?: number;
  label?: string;
}) {
  const styles = useStyles();
  const [open, setOpen] = useState<number | null>(null);
  if (photos.length === 0) return null;
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {photos.map((p, i) => (
          <Pressable
            key={p.path}
            accessibilityRole="imagebutton"
            accessibilityLabel={`${label} ${i + 1} จาก ${photos.length} แตะเพื่อดูรูปใหญ่`}
            onPress={() => setOpen(i)}
            style={({ pressed }) => [pressed && styles.pressed]}>
            <Image
              source={{ uri: reviewPhotoUrl(p.path) }}
              style={[styles.thumb, { width: size, height: size }]}
              contentFit="cover"
              transition={150}
              recyclingKey={p.path}
            />
          </Pressable>
        ))}
      </ScrollView>
      {open !== null && <PhotoViewer photos={photos} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** ดูรูปเต็มจอ มีปุ่มก่อนหน้า/ถัดไป (พื้นดำเสมอเหมือนแอปรูปทั่วไป) */
export function PhotoViewer({ photos, start, onClose }: { photos: PhotoItem[]; start: number; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(start);
  const p = photos[i];
  const go = (d: number) => setI((v) => (v + d + photos.length) % photos.length);
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <View style={[viewer.root, { paddingTop: insets.top, paddingBottom: insets.bottom + 12 }]}>
        <View style={viewer.top}>
          <Text style={viewer.count}>
            {i + 1}/{photos.length}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="ปิดรูป" onPress={onClose} hitSlop={8} style={viewer.btn}>
            <Icon name="close" size={20} color="#FFFFFF" strokeWidth={2.4} />
          </Pressable>
        </View>
        <Image
          source={{ uri: reviewPhotoUrl(p.path) }}
          style={viewer.img}
          contentFit="contain"
          transition={150}
          accessibilityLabel={p.caption ? `รูปจาก ${p.caption}` : 'รูปจากรีวิว'}
        />
        {p.caption ? (
          <Text style={viewer.caption} numberOfLines={2}>
            {p.caption}
          </Text>
        ) : null}
        {photos.length > 1 && (
          <View style={viewer.nav}>
            <Pressable accessibilityRole="button" accessibilityLabel="รูปก่อนหน้า" onPress={() => go(-1)} style={viewer.btn}>
              <View style={viewer.flip}>
                <Icon name="chevron" size={22} color="#FFFFFF" strokeWidth={2.4} />
              </View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="รูปถัดไป" onPress={() => go(1)} style={viewer.btn}>
              <Icon name="chevron" size={22} color="#FFFFFF" strokeWidth={2.4} />
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    strip: { gap: 8 },
    thumb: { borderRadius: 12, backgroundColor: C.surfaceMuted },
    pressed: { opacity: 0.75 },
  }),
);

// โปรแกรมดูรูปพื้นดำทั้งสองธีม จึงใช้สีคงที่
const viewer = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 8 },
  count: { fontFamily: Font.semi, fontSize: 15, color: '#FFFFFF', paddingHorizontal: 8 },
  btn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  img: { flex: 1, marginVertical: 12 },
  caption: { fontFamily: Font.medium, fontSize: 14, color: '#E6E6E6', textAlign: 'center', paddingHorizontal: 24 },
  nav: { flexDirection: 'row', justifyContent: 'center', gap: 24, marginTop: 12 },
  flip: { transform: [{ rotate: '180deg' }] },
});
