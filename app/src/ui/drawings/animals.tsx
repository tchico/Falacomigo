// Animals on the 100 × 100 canvas: faces where that's what children recognise, a gull in flight like Gui's friends.
import { Circle, Ellipse, G, Path } from 'react-native-svg';
import { INK, outline } from './kit';

const eye = (x: number, y: number, r = 3) => <Circle cx={x} cy={y} r={r} fill={INK} stroke="none" />;

export const Seagull = () => (
  <G {...outline}>
    <Path d="M50 52 Q30 22 8 34 Q30 38 40 56 Z" fill="#D9DEE4" />
    <Ellipse cx={54} cy={58} rx={26} ry={13} fill="#FFFFFF" />
    <Path d="M56 52 Q74 22 94 30 Q76 38 66 58 Z" fill="#C2C9D2" />
    <Circle cx={30} cy={52} r={10} fill="#FFFFFF" />
    <Path d="M21 52 L10 55 L21 57 Z" fill="#F2B43C" />
    {eye(28, 50, 2)}
    <Path d="M80 60 L92 58 L84 66 Z" fill="#FFFFFF" />
  </G>
);

export const Cow = () => (
  <G {...outline}>
    <Path d="M26 30 Q16 18 20 12 Q30 18 34 28 Z M74 30 Q84 18 80 12 Q70 18 66 28 Z" fill="#F7EBC8" />
    <Ellipse cx={20} cy={40} rx={12} ry={7} fill="#FFFFFF" transform="rotate(-20 20 40)" />
    <Ellipse cx={80} cy={40} rx={12} ry={7} fill="#FFFFFF" transform="rotate(20 80 40)" />
    <Path d="M28 32 Q50 20 72 32 L74 64 Q50 70 26 64 Z" fill="#FFFFFF" />
    <Path d="M30 34 Q40 30 42 42 Q34 48 30 42 Z M60 28 Q70 30 70 40 Q62 42 60 28 Z" fill="#2E2A2A" stroke="none" />
    {eye(40, 46)}
    {eye(60, 46)}
    <Ellipse cx={50} cy={70} rx={22} ry={15} fill="#F2A7B8" />
    <Ellipse cx={42} cy={70} rx={3} ry={4} fill={INK} stroke="none" />
    <Ellipse cx={58} cy={70} rx={3} ry={4} fill={INK} stroke="none" />
  </G>
);

export const Horse = () => (
  <G {...outline}>
    <Path d="M30 90 L36 56 Q30 30 46 18 L50 8 L56 20 Q80 30 86 60 Q88 70 80 72 Q70 72 66 62 L60 54 L58 90 Z" fill="#B5804F" />
    <Path d="M46 18 Q34 28 34 50 Q30 64 34 90 L26 90 Q22 60 30 40 Q34 24 46 18 Z" fill="#5A3A22" />
    <Ellipse cx={80} cy={64} rx={8} ry={7} fill="#94643A" />
    <Circle cx={82} cy={64} r={1.6} fill={INK} stroke="none" />
    {eye(64, 36)}
  </G>
);

export const Donkey = () => (
  <G {...outline}>
    <Path d="M34 36 Q22 6 30 4 Q40 10 42 32 Z M66 36 Q78 6 70 4 Q60 10 58 32 Z" fill="#9AA0A8" />
    <Path d="M30 34 Q50 24 70 34 L72 66 Q50 74 28 66 Z" fill="#AEB4BC" />
    {eye(40, 46)}
    {eye(60, 46)}
    <Ellipse cx={50} cy={72} rx={20} ry={14} fill="#E4E6EA" />
    <Ellipse cx={43} cy={72} rx={2.5} ry={3.5} fill={INK} stroke="none" />
    <Ellipse cx={57} cy={72} rx={2.5} ry={3.5} fill={INK} stroke="none" />
  </G>
);

export const Chicken = () => (
  <G {...outline}>
    <Path d="M30 90 L34 80 M46 90 L44 80" stroke="#E09A2E" strokeWidth={3} fill="none" />
    <Ellipse cx={46} cy={60} rx={30} ry={24} fill="#FFFFFF" />
    <Path d="M70 50 Q92 40 86 66 Q80 56 72 62 Z" fill="#FFFFFF" />
    <Path d="M40 56 Q52 50 58 62 Q48 70 40 56 Z" fill="#EDEDED" />
    <Circle cx={28} cy={36} r={14} fill="#FFFFFF" />
    <Path d="M20 24 Q22 14 28 20 Q30 12 36 22" fill="#D2452F" />
    <Path d="M15 36 L6 40 L15 43 Z" fill="#F2B43C" />
    <Path d="M18 44 Q16 52 22 50" fill="#D2452F" />
    {eye(26, 34, 2.4)}
  </G>
);

export const Dog = () => (
  <G {...outline}>
    <Path d="M28 28 Q10 30 14 62 Q22 60 30 48 Z M72 28 Q90 30 86 62 Q78 60 70 48 Z" fill="#8A5A33" />
    <Path d="M28 30 Q50 16 72 30 Q80 60 66 76 Q50 86 34 76 Q20 60 28 30 Z" fill="#D9A55B" />
    <Ellipse cx={50} cy={64} rx={14} ry={11} fill="#F7EBC8" />
    {eye(40, 46)}
    {eye(60, 46)}
    <Ellipse cx={50} cy={58} rx={5} ry={3.5} fill={INK} stroke="none" />
    <Path d="M44 66 Q50 70 56 66" fill="none" />
  </G>
);
