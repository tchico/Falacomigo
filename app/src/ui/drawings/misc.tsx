// The rest: beach things, the trip, directions, the body and feelings, on the 100 × 100 canvas.
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { INK, outline } from './kit';
import { Person } from './people';

export const Ball = () => (
  <G {...outline}>
    <Circle cx={50} cy={52} r={36} fill="#FFFFFF" />
    <Path d="M50 16 A36 36 0 0 0 50 88 Q24 52 50 16 Z" fill="#3C8DBC" />
    <Path d="M50 16 A36 36 0 0 1 50 88 Q76 52 50 16 Z" fill="#F2B43C" />
    <Path d="M50 16 Q38 52 50 88 Q62 52 50 16 Z" fill="#E76F51" />
    <Circle cx={50} cy={52} r={36} fill="none" />
    <Path d="M30 30 Q36 24 44 22" stroke="#FFFFFF" strokeWidth={4} fill="none" opacity={0.8} />
  </G>
);

export const Bucket = () => (
  <G {...outline}>
    <Path d="M24 36 Q50 4 76 36" fill="none" stroke="#9AA5B1" strokeWidth={3} />
    <Path d="M20 36 L80 36 L72 88 L28 88 Z" fill="#E76F51" />
    <Ellipse cx={50} cy={36} rx={30} ry={7} fill="#F3D9A4" />
    <Path d="M78 52 L92 24" stroke="#3C8DBC" strokeWidth={4} />
    <Path d="M88 16 L98 22 L92 32 L84 26 Z" fill="#3C8DBC" />
  </G>
);

export const Ticket = () => (
  <G {...outline}>
    <Path d="M8 28 L92 28 L92 42 Q84 50 92 58 L92 72 L8 72 L8 58 Q16 50 8 42 Z" fill="#F2B43C" />
    <Path d="M66 30 L66 70" strokeDasharray="4 4" fill="none" />
    <Rect x={18} y={38} width={38} height={6} rx={2} fill="#FFFFFF" />
    <Rect x={18} y={50} width={28} height={6} rx={2} fill="#FFFFFF" />
    <Circle cx={79} cy={50} r={7} fill="#D2452F" />
  </G>
);

export const Train = () => (
  <G {...outline}>
    <Path d="M6 86 L94 86" fill="none" />
    <Path d="M10 30 Q10 20 22 20 L84 20 Q92 20 92 30 L92 78 L10 78 Z" fill="#3C6FB0" />
    <Rect x={18} y={30} width={18} height={16} rx={3} fill="#CDE6F7" />
    <Rect x={42} y={30} width={18} height={16} rx={3} fill="#CDE6F7" />
    <Rect x={66} y={30} width={18} height={16} rx={3} fill="#CDE6F7" />
    <Rect x={10} y={56} width={82} height={6} fill="#F2B43C" />
    <Circle cx={28} cy={80} r={7} fill="#4A4F57" />
    <Circle cx={74} cy={80} r={7} fill="#4A4F57" />
  </G>
);

/** A road sign: an arrow pointing the way. */
function Sign({ rotate }: { rotate: number }) {
  return (
    <G {...outline}>
      <Rect x={46} y={56} width={8} height={38} rx={2} fill="#9AA5B1" />
      <Rect x={14} y={14} width={72} height={50} rx={10} fill="#3C8DBC" />
      <G transform={`rotate(${rotate} 50 39)`}>
        <Path d="M30 39 L54 22 L54 32 L72 32 L72 46 L54 46 L54 56 Z" fill="#FFFFFF" />
      </G>
    </G>
  );
}
export const Left = () => <Sign rotate={0} />;
export const Right = () => <Sign rotate={180} />;
export const Straight = () => <Sign rotate={90} />;

export const Fire = () => (
  <G {...outline}>
    <Path d="M50 10 Q74 34 70 60 Q68 80 50 82 Q32 80 30 60 Q28 42 40 30 Q42 44 50 46 Q44 26 50 10 Z" fill="#F28C28" />
    <Path d="M50 40 Q64 56 60 70 Q56 80 50 80 Q42 78 42 68 Q42 58 50 52 Z" fill="#F2D13C" />
    <Path d="M18 88 L82 76 M18 76 L82 88" strokeWidth={7} stroke="#8A5A33" />
  </G>
);

export const Guitar = () => (
  <G {...outline}>
    <Rect x={63} y={6} width={9} height={46} rx={3} fill="#8A5A33" transform="rotate(30 67 29)" />
    <Path d="M40 40 Q52 36 56 48 Q62 54 60 66 Q58 90 34 90 Q12 90 14 68 Q14 56 24 52 Q28 42 40 40 Z" fill="#E09A2E" />
    <Circle cx={36} cy={66} r={7} fill="#5A3A22" />
    <Path d="M30 80 L44 76" strokeWidth={3} />
  </G>
);

export const Foot = () => (
  <G {...outline}>
    <Path d="M38 14 Q62 12 64 38 Q66 56 76 66 Q82 76 74 84 Q62 92 44 88 Q28 84 30 64 Q32 44 30 30 Q30 16 38 14 Z" fill="#F2C9A0" />
    {[[40, 10], [50, 10], [58, 13], [64, 19], [68, 26]].map(([x, y], i) => <Circle key={i} cx={x - 6} cy={y + 2} r={i === 0 ? 6 : 4.2} fill="#F2C9A0" />)}
    <Rect x={44} y={56} width={30} height={10} rx={3} fill="#FFFFFF" transform="rotate(20 59 61)" />
  </G>
);

/** Feelings and aches: a child's face, and where it hurts. */
export const Happy = () => <Person look={{ child: true, hair: 'curly', hairColor: '#4A3426', outfit: '#F2B43C' }} mood="happy" />;
export const Sad = () => <Person look={{ child: true, hair: 'curly', hairColor: '#4A3426', outfit: '#5B8DD6' }} mood="sad" />;
export const Sleepy = () => (
  <G>
    <Person look={{ child: true, hair: 'curly', hairColor: '#4A3426', outfit: '#9B6FB0' }} mood="sleepy" />
    <Path d="M74 12 L84 12 L74 22 L84 22 M86 2 L92 2 L86 8 L92 8" fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
  </G>
);
export const Head = () => (
  <G>
    <Person look={{ child: true, hair: 'short', hairColor: '#4A3426', outfit: '#7FBF6E' }} mood="ouch" />
    <Rect x={30} y={25} width={40} height={8} rx={3} fill="#FFFFFF" {...outline} />
    <Path d="M16 20 L22 26 M84 20 L78 26 M14 34 L22 34" stroke="#D2452F" strokeWidth={3} strokeLinecap="round" />
  </G>
);
export const Tummy = () => (
  <G>
    <Person look={{ child: true, hair: 'short', hairColor: '#4A3426', outfit: '#F2B43C' }} mood="sick" />
    {/* A swirl where it hurts. */}
    <Path d="M50 87 Q50 83 54 84 Q58 86 56 91 Q52 96 46 93 Q40 88 44 82 Q50 76 58 79" fill="none" stroke="#D2452F" strokeWidth={2.6} strokeLinecap="round" />
  </G>
);

