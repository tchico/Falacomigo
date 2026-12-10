// Things in the scenes, drawn on the 100 × 100 canvas. Unit 4's places also say where "on", "under", "in" and
// "behind" are on them, for the where-is-it pictures.
import type { ReactElement } from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { INK, outline } from './kit';

/** The lost map from Unit 4: a folded paper map with a red X. Drawn around (0, 0), about 34 wide. */
export function MapThing() {
  return (
    <G>
      <Path d="M-17 -11 L-6 -14 L6 -11 L17 -14 L17 11 L6 14 L-6 11 L-17 14 Z" fill="#F7EBC8" {...outline} />
      <Path d="M-6 -14 L-6 11 M6 -11 L6 14" stroke={INK} strokeWidth={1.4} />
      <Path d="M-14 4 Q-9 -4 -2 2 Q4 7 12 -2" fill="none" stroke="#3C8DBC" strokeWidth={2.2} />
      <Circle cx={-10} cy={-6} r={3} fill="#7FBF6E" />
      <Path d="M8 3 L13 8 M13 3 L8 8" stroke="#D2452F" strokeWidth={2.4} strokeLinecap="round" />
    </G>
  );
}

export function Chair() {
  return (
    <G {...outline}>
      <Rect x={58} y={18} width={8} height={72} rx={2} fill="#B07D4D" />
      <Rect x={30} y={18} width={36} height={8} rx={3} fill="#C99563" />
      <Rect x={30} y={32} width={36} height={6} rx={3} fill="#C99563" />
      <Rect x={22} y={52} width={46} height={9} rx={3} fill="#C99563" />
      <Rect x={25} y={61} width={7} height={29} rx={2} fill="#B07D4D" />
      <Rect x={59} y={61} width={7} height={29} rx={2} fill="#B07D4D" />
    </G>
  );
}

export function Boat() {
  return (
    <G {...outline}>
      <Path d="M50 14 L50 58" fill="none" />
      <Path d="M52 16 L76 52 L52 52 Z" fill="#FFFFFF" />
      <Path d="M8 58 L92 58 L80 80 L20 80 Z" fill="#C9612F" />
      <Path d="M14 66 L86 66" stroke="#F7EBC8" strokeWidth={3} />
      <Path d="M2 86 Q12 80 22 86 T42 86 T62 86 T82 86 T102 86" fill="none" stroke="#3C8DBC" strokeWidth={3} />
    </G>
  );
}

export function Basket() {
  return (
    <G {...outline}>
      <Path d="M30 48 Q50 14 70 48" fill="none" stroke="#8A5A33" strokeWidth={5} />
      <Path d="M30 48 Q50 14 70 48" fill="none" />
      <Path d="M16 50 L84 50 L76 88 L24 88 Z" fill="#D9A55B" />
      <Path d="M20 62 L80 62 M22 75 L78 75 M36 50 L38 88 M50 50 L50 88 M64 50 L62 88" stroke="#8A5A33" strokeWidth={1.8} />
      <Rect x={12} y={45} width={76} height={8} rx={4} fill="#C08A45" />
    </G>
  );
}

export function Door() {
  return (
    <G {...outline}>
      <Rect x={26} y={10} width={48} height={82} rx={3} fill="#3C6FB0" />
      <Rect x={33} y={18} width={34} height={28} rx={2} fill="#4C80C2" />
      <Rect x={33} y={52} width={34} height={32} rx={2} fill="#4C80C2" />
      <Circle cx={66} cy={52} r={3.4} fill="#F2B43C" />
      <Rect x={20} y={90} width={60} height={5} rx={2} fill="#9AA5B1" />
    </G>
  );
}

export function Bridge() {
  return (
    <G {...outline}>
      <Path d="M0 84 Q50 74 100 84 L100 100 L0 100 Z" fill="#3C8DBC" />
      <Path d="M4 52 L96 52 L96 60 L4 60 Z" fill="#B5804F" />
      <Path d="M14 60 Q50 30 86 60" fill="none" stroke="#8A5A33" strokeWidth={4} />
      <Rect x={10} y={60} width={8} height={28} fill="#94643A" />
      <Rect x={82} y={60} width={8} height={28} fill="#94643A" />
      <Path d="M4 44 L96 44 M14 44 L14 52 M32 44 L32 52 M50 44 L50 52 M68 44 L68 52 M86 44 L86 52" stroke={INK} strokeWidth={2} />
    </G>
  );
}

export type WherePlace = 'chair' | 'boat' | 'basket' | 'door' | 'bridge';
export type WhereRel = 'under' | 'on' | 'in' | 'behind';

/** Each place: its drawing, and where a small thing goes for each relation. */
export const PLACES: Record<WherePlace, { draw: () => ReactElement; at: Partial<Record<WhereRel, [number, number]>> }> = {
  chair: { draw: Chair, at: { under: [45, 80], on: [45, 43], behind: [76, 40] } },
  boat: { draw: Boat, at: { on: [30, 46], in: [32, 52], behind: [86, 44] } },
  basket: { draw: Basket, at: { in: [42, 40], on: [50, 36], behind: [80, 38] } },
  door: { draw: Door, at: { behind: [80, 44] } },
  bridge: { draw: Bridge, at: { on: [50, 40], under: [50, 72] } },
};

/** Things a "where" picture can show. */
export const THINGS: Record<string, () => ReactElement> = { map: MapThing };

export function Shadow({ x, y }: { x: number; y: number }) {
  return <Ellipse cx={x} cy={y} rx={14} ry={3} fill={INK} opacity={0.15} />;
}
