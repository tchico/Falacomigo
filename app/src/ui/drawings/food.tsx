// Food and drink, on the 100 × 100 canvas.
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { INK, outline } from './kit';

export const Bread = () => (
  <G {...outline}>
    <Path d="M12 64 Q12 36 50 34 Q88 36 88 64 L88 72 Q88 80 80 80 L20 80 Q12 80 12 72 Z" fill="#D9A55B" />
    <Path d="M32 46 L40 58 M48 42 L56 56 M64 44 L72 56" stroke="#8A5A33" strokeWidth={2.4} fill="none" />
  </G>
);

export const Soup = () => (
  <G {...outline}>
    <Path d="M36 30 Q30 22 36 14 M50 30 Q44 20 50 10 M64 30 Q58 22 64 14" stroke="#9AA5B1" fill="none" />
    <Path d="M10 48 L90 48 Q88 84 50 86 Q12 84 10 48 Z" fill="#F7EBC8" />
    <Ellipse cx={50} cy={48} rx={40} ry={8} fill="#E3A14A" />
    <Circle cx={38} cy={47} r={3} fill="#7FBF6E" stroke="none" />
    <Circle cx={58} cy={49} r={3} fill="#D2452F" stroke="none" />
    <Path d="M30 86 L70 86" />
  </G>
);

export const Fish = () => (
  <G {...outline}>
    <Path d="M70 50 L92 32 L90 68 Z" fill="#5B9BC9" />
    <Ellipse cx={46} cy={50} rx={34} ry={20} fill="#7FB3D5" />
    <Path d="M40 31 Q48 20 58 32" fill="#5B9BC9" />
    <Path d="M56 40 Q62 50 56 60" fill="none" />
    <Circle cx={26} cy={46} r={4} fill="#FFFFFF" />
    <Circle cx={26} cy={46} r={1.8} fill={INK} stroke="none" />
  </G>
);

function Glass({ fill, level }: { fill: string; level: number }) {
  const inset = (level - 20) * 0.088;
  return (
    <G {...outline}>
      <Path d={`M${28 + inset} ${level} L${72 - inset} ${level} L66 88 L34 88 Z`} fill={fill} stroke="none" />
      <Path d={`M${28 + inset} ${level} L${72 - inset} ${level}`} stroke={INK} strokeWidth={1.6} />
      <Path d="M28 20 L72 20 L66 88 L34 88 Z" fill="none" />
      <Path d="M36 30 L38 78" stroke="#FFFFFF" strokeWidth={3} opacity={0.7} />
    </G>
  );
}

export const Water = () => <Glass fill="#9DD3F2" level={36} />;
export const Milk = () => <Glass fill="#F3EEE2" level={30} />;

export const Biscuit = () => (
  <G {...outline}>
    <Circle cx={50} cy={50} r={34} fill="#D9A55B" />
    {[[38, 38], [60, 34], [64, 56], [42, 62], [52, 48], [30, 52]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={4} fill="#6B4226" stroke="none" />)}
  </G>
);

export const Plate = () => (
  <G {...outline}>
    <Path d="M12 26 L12 46 M8 26 L8 40 Q8 46 12 46 Q16 46 16 40 L16 26 M12 46 L12 80" fill="none" />
    <Ellipse cx={52} cy={54} rx={30} ry={30} fill="#FFFFFF" />
    <Ellipse cx={52} cy={54} rx={20} ry={20} fill="#F4EFE4" />
    <Path d="M92 26 Q84 36 88 50 L92 50 L92 80" fill="#E4E8EC" />
  </G>
);

export const Octopus = () => (
  <G {...outline}>
    {[18, 32, 46, 60, 74].map((x, i) => <Path key={i} d={`M${x + 4} 56 Q${x - 4} 74 ${x + 2} 88 Q${x + 8} 80 ${x + 12} 58`} fill="#C77DBB" />)}
    <Path d="M18 58 Q16 14 50 14 Q84 14 82 58 Z" fill="#D08BC6" />
    <Circle cx={40} cy={40} r={4.5} fill="#FFFFFF" />
    <Circle cx={60} cy={40} r={4.5} fill="#FFFFFF" />
    <Circle cx={40} cy={41} r={2} fill={INK} stroke="none" />
    <Circle cx={60} cy={41} r={2} fill={INK} stroke="none" />
    <Path d="M44 50 Q50 54 56 50" fill="none" />
  </G>
);

export const Sandwich = () => (
  <G {...outline}>
    <Path d="M10 70 L50 22 L90 70 Z" fill="#F3D9A4" />
    <Path d="M12 70 Q30 62 50 72 Q70 62 88 70 L88 76 L12 76 Z" fill="#7FBF6E" />
    <Path d="M12 76 L88 76 L86 84 L14 84 Z" fill="#E76F51" />
    <Path d="M14 84 L86 84 L84 90 L16 90 Z" fill="#F3D9A4" />
  </G>
);

export const Egg = () => (
  <G {...outline}>
    <Path d="M50 12 Q78 14 80 56 Q80 86 50 88 Q20 86 20 56 Q22 14 50 12 Z" fill="#FBF3E2" />
    <Path d="M36 36 Q38 28 44 24" stroke="#FFFFFF" strokeWidth={4} fill="none" />
  </G>
);

export const Cake = () => (
  <G {...outline}>
    <Rect x={47} y={14} width={6} height={18} rx={2} fill="#7CC4F0" />
    <Path d="M50 4 Q56 10 50 14 Q44 10 50 4 Z" fill="#F2B43C" />
    <Rect x={16} y={56} width={68} height={30} rx={6} fill="#F2A7B8" />
    <Rect x={22} y={32} width={56} height={26} rx={6} fill="#FBE1E6" />
    <Path d="M22 44 Q30 50 38 44 T54 44 T70 44 T78 44" fill="none" stroke="#E26D8C" />
    <Path d="M16 70 Q26 76 36 70 T56 70 T76 70 T84 70" fill="none" stroke="#FFFFFF" strokeWidth={3} />
  </G>
);

export const IceCream = () => (
  <G {...outline}>
    <Path d="M32 50 L50 92 L68 50 Z" fill="#E0A85E" />
    <Path d="M38 58 L60 66 M42 70 L56 76" stroke="#B07D4D" strokeWidth={1.8} />
    <Circle cx={40} cy={42} r={13} fill="#F2A7B8" />
    <Circle cx={60} cy={42} r={13} fill="#FFF4D6" />
    <Circle cx={50} cy={26} r={13} fill="#8A5A33" />
    <Circle cx={50} cy={13} r={4} fill="#D2452F" />
  </G>
);

export const Medicine = () => (
  <G {...outline}>
    <Rect x={16} y={34} width={30} height={50} rx={5} fill="#F2B43C" />
    <Rect x={20} y={22} width={22} height={13} rx={2} fill="#FFFFFF" />
    <Rect x={20} y={50} width={22} height={16} rx={2} fill="#FFFFFF" />
    <Path d="M31 53 L31 63 M26 58 L36 58" stroke="#D2452F" strokeWidth={3} />
    <Path d="M52 72 L84 40" strokeWidth={5} stroke="#9AA5B1" />
    <Ellipse cx={86} cy={36} rx={9} ry={6} fill="#E26D8C" transform="rotate(-45 86 36)" />
  </G>
);
