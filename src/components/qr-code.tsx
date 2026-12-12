import QRCode from 'qrcode';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

/**
 * QR code วาดด้วย SVG (ไม่ต้องใช้ native module)
 * ใช้สีดำบนขาวเสมอแม้อยู่ในโหมดมืด เพราะกล้องบางรุ่นอ่าน QR สีกลับด้านไม่ได้
 */
export function QrCode({ value, size }: { value: string; size: number }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const n = modules.size;
  const quiet = 4; // ขอบขาวรอบ QR ตามมาตรฐาน
  const total = n + quiet * 2;

  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules.get(r, c)) d += `M${c + quiet} ${r + quiet}h1v1h-1z`;
    }
  }

  return (
    <View accessible accessibilityRole="image" accessibilityLabel="QR code ตั๋วเดินทาง">
      <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`}>
        <Rect width={total} height={total} fill="#FFFFFF" />
        <Path d={d} fill="#000000" />
      </Svg>
    </View>
  );
}
