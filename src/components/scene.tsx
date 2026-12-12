import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { SceneColors } from '@/data/tours';
import { useColors } from '@/theme/theme-provider';

// ภาพทัวร์จริง (รองรับทั้งไฟล์ในเครื่องและ URL จาก Supabase)
// มีภาพวิว SVG เป็นพื้นหลังระหว่างโหลดหรือกรณีโหลดรูปไม่สำเร็จ และหรี่ภาพลงเล็กน้อยในโหมดมืด
export function Scene({
  scene,
  image,
  style,
}: {
  scene: SceneColors;
  image?: ImageSource;
  style?: StyleProp<ViewStyle>;
}) {
  const C = useColors();
  return (
    <View style={[styles.box, style]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice">
        <Rect width={160} height={120} fill={scene.sky} />
        <Circle cx={112} cy={34} r={14} fill={scene.sun} />
        <Path d="M0 64 L30 36 L52 56 L86 24 L118 58 L160 38 V120 H0Z" fill={scene.far} />
        <Path d="M0 80 Q34 66 70 76 T160 70 V120 H0Z" fill={scene.mid} />
        <Path d="M0 94 Q50 86 100 94 T160 92 V120 H0Z" fill={scene.near} />
        <Path
          d="M20 106h26M70 112h36M118 104h22"
          stroke="#FFFFFF"
          strokeOpacity={0.45}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
      {image && (
        <Image
          source={image}
          contentFit="cover"
          transition={250}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: C.sceneScrim }]} pointerEvents="none" />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
  },
});
