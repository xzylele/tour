import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'bell'
  | 'home'
  | 'compass'
  | 'suitcase'
  | 'user'
  | 'search'
  | 'close'
  | 'heart'
  | 'back'
  | 'arrowUpRight'
  | 'arrowRight'
  | 'star'
  | 'plus'
  | 'minus'
  | 'plane'
  | 'pulse'
  | 'pin'
  | 'sun'
  | 'moon'
  | 'phone'
  | 'lock'
  | 'check'
  | 'chat'
  | 'send'
  | 'wave'
  | 'mountain'
  | 'city'
  | 'calendar'
  | 'chevron'
  | 'gift'
  | 'clock'
  | 'filter'
  | 'sort';

type Props = {
  name: IconName;
  size?: number;
  color: string;
  filled?: boolean; // สำหรับ home / suitcase / heart / star
  strokeWidth?: number;
};

// ไอคอนเส้นชุดเดียวกับในดีไซน์ (viewBox 24×24)
export function Icon({ name, size = 22, color, filled = false, strokeWidth = 1.9 }: Props) {
  const stroke = { stroke: color, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  const fill = filled ? color : 'none';

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {name === 'home' && (
        <Path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z" fill={fill} {...stroke} />
      )}
      {name === 'compass' && (
        <>
          <Circle cx={12} cy={12} r={9} {...stroke} />
          <Path d="m15.5 8.5-2 5-5 2 2-5Z" {...stroke} />
        </>
      )}
      {name === 'suitcase' && (
        <>
          <Rect x={3} y={7} width={18} height={13} rx={2.5} fill={fill} {...stroke} />
          <Path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" {...stroke} />
          {!filled && <Path d="M3 13h18" {...stroke} />}
        </>
      )}
      {name === 'user' && (
        <>
          <Circle cx={12} cy={8} r={4} fill={fill} {...stroke} />
          <Path d="M4 21a8 8 0 0 1 16 0" {...stroke} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx={11} cy={11} r={7} {...stroke} />
          <Path d="m20 20-3.5-3.5" {...stroke} />
        </>
      )}
      {name === 'close' && <Path d="M6 6l12 12M18 6 6 18" {...stroke} />}
      {name === 'heart' && (
        <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" fill={fill} {...stroke} />
      )}
      {name === 'back' && <Path d="M15 5l-7 7 7 7" {...stroke} />}
      {name === 'arrowUpRight' && <Path d="M7 17 17 7M9 7h8v8" {...stroke} />}
      {name === 'arrowRight' && <Path d="M5 12h14M13 6l6 6-6 6" {...stroke} />}
      {name === 'star' && (
        <Path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z" fill={color} />
      )}
      {name === 'chat' && (
        <Path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" fill={fill} {...stroke} />
      )}
      {name === 'send' && <Path d="M21 3 10 14M21 3l-6.5 18-4.5-7-7-4.5Z" {...stroke} />}
      {name === 'plus' && <Path d="M12 5v14M5 12h14" {...stroke} />}
      {name === 'minus' && <Path d="M5 12h14" {...stroke} />}
      {name === 'plane' && (
        <Path
          d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V8.5l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-5Z"
          fill={color}
          transform="rotate(90 12 12)"
        />
      )}
      {name === 'pulse' && <Path d="M3 12h4l3-8 4 16 3-8h4" {...stroke} />}
      {name === 'pin' && (
        <>
          <Path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11Z" {...stroke} />
          <Circle cx={12} cy={10} r={2.5} {...stroke} />
        </>
      )}
      {name === 'sun' && (
        <>
          <Circle cx={12} cy={12} r={4} {...stroke} />
          <Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" {...stroke} />
        </>
      )}
      {name === 'moon' && <Path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" {...stroke} />}
      {name === 'phone' && (
        <>
          <Path d="M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5Z" {...stroke} />
          <Path d="M11 18.5h2" {...stroke} />
        </>
      )}
      {name === 'lock' && (
        <>
          <Path d="M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5Z" {...stroke} />
          <Path d="M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2" {...stroke} />
        </>
      )}
      {name === 'bell' && (
        <>
          <Path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15l1.5-2Z" {...stroke} />
          <Path d="M10 20.5a2 2 0 0 0 4 0" {...stroke} />
        </>
      )}
      {name === 'check' && <Path d="M5 12.5l4.5 4.5L19 7.5" {...stroke} />}
      {name === 'wave' && (
        <>
          <Path d="M2 16c3 0 3-2 5-2s2 2 5 2 3-2 5-2 2 2 5 2M2 20c3 0 3-2 5-2s2 2 5 2 3-2 5-2 2 2 5 2" {...stroke} />
          <Circle cx={12} cy={7} r={3} {...stroke} />
        </>
      )}
      {name === 'mountain' && <Path d="M2 20 9 8l4 6 3-4 6 10Z" {...stroke} />}
      {name === 'city' && <Path d="M3 21V9l5-3v15M8 21V4l8 3v14M16 21v-9l5 2v7M2 21h20" {...stroke} />}
      {name === 'calendar' && (
        <>
          <Rect x={3} y={5} width={18} height={16} rx={2} {...stroke} />
          <Path d="M3 10h18M8 3v4M16 3v4" {...stroke} />
        </>
      )}
      {name === 'chevron' && <Path d="M9 6l6 6-6 6" {...stroke} />}
      {name === 'filter' && <Path d="M4 6h16M7 12h10M10 18h4" {...stroke} />}
      {name === 'sort' && <Path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" {...stroke} />}
      {name === 'gift' && (
        <>
          <Rect x={3} y={8} width={18} height={13} rx={2} {...stroke} />
          <Path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1s6 1 6 1Zm0 0c2-4 6-4 6-1s-6 1-6 1Z" {...stroke} />
        </>
      )}
      {name === 'clock' && (
        <>
          <Circle cx={12} cy={12} r={9} {...stroke} />
          <Path d="M12 7v5l3 2" {...stroke} />
        </>
      )}
    </Svg>
  );
}
