import { type ImageSource } from 'expo-image';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { Scene } from '@/components/scene';
import { Font } from '@/constants/theme';
import type { SceneColors } from '@/data/tours';

/**
 * ภาพหัวหน้าทัวร์: รูปหลัก + รูปเพิ่มเติม ปัดซ้าย-ขวาดูได้ (มีตัวนับ "2/5")
 * ถ้าไม่มีรูปเพิ่มเติม แสดงรูปหลักรูปเดียวเหมือนเดิม
 */
export function TourGallery(props: { scene: SceneColors; cover?: ImageSource; gallery?: string[]; height: number }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const extra = props.gallery ?? [];

  if (extra.length === 0) return <Scene scene={props.scene} image={props.cover} style={{ height: props.height }} />;

  const pages: (ImageSource | undefined)[] = [props.cover, ...extra.map((uri) => ({ uri }))];
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(Math.max(0, Math.min(pages.length - 1, i)));
  };

  return (
    <View
      style={{ height: props.height }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`รูปทัวร์ ${index + 1} จาก ${pages.length} ปัดเพื่อดูรูปถัดไป`}>
      {width > 0 && (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={32}>
          {pages.map((img, i) => (
            <Scene key={i} scene={props.scene} image={img} style={{ width, height: props.height }} />
          ))}
        </ScrollView>
      )}
      <View style={styles.counter} pointerEvents="none">
        <Text style={styles.counterText}>
          {index + 1}/{pages.length}
        </Text>
      </View>
      <View style={styles.dots} pointerEvents="none">
        {pages.map((_, i) => (
          <View key={i} style={[styles.dot, i === index && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
}

// อยู่บนรูปถ่ายเสมอ จึงใช้สีคงที่ (ขาว/ดำโปร่ง) ไม่เปลี่ยนตามธีม
const styles = StyleSheet.create({
  counter: {
    position: 'absolute',
    right: 16,
    bottom: 40,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  counterText: { fontFamily: Font.semi, fontSize: 12, color: '#FFFFFF' },
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 44,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  dotOn: { width: 18, backgroundColor: '#FFFFFF' },
});
