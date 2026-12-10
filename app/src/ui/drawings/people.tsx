// People, head and shoulders: the local characters (their "look" is in the content pack), the family photos, the
// faces at the window and the feelings. Built from parts so every character can look like themselves.
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { Look } from '../../content/types';
import { INK, outline } from './kit';

export type { Look };


export type Mood = 'smile' | 'happy' | 'sad' | 'sleepy' | 'ouch' | 'sick';

const SKIN = '#F2C9A0';
const CHEEK = '#F29C9C';

export function Person({ look = {}, mood = 'smile' }: { look?: Look; mood?: Mood }) {
  const skin = mood === 'sick' ? '#D5E3B5' : look.skin ?? SKIN;
  const hairColor = look.hairColor ?? '#4A3426';
  const outfit = look.coat ? '#FFFFFF' : look.outfit ?? '#5B8DD6';
  const r = look.child ? 21 : 22;
  const cy = look.child ? 47 : 44;
  const hair = look.hair ?? 'short';
  return (
    <G>
      {/* Long hair falls behind the shoulders. */}
      {hair === 'long' ? <Path d={`M27 ${cy - 4} Q25 ${cy - 30} 50 ${cy - 29} Q75 ${cy - 30} 73 ${cy - 4} L76 ${cy + 30} Q50 ${cy + 36} 24 ${cy + 30} Z`} fill={hairColor} {...outline} /> : null}
      {hair === 'ponytail' ? <Path d={`M70 ${cy - 14} Q88 ${cy - 6} 82 ${cy + 18} Q78 ${cy + 4} 68 ${cy - 2} Z`} fill={hairColor} {...outline} /> : null}
      {/* Body. */}
      <Path d="M14 100 Q16 72 50 70 Q84 72 86 100 Z" fill={outfit} {...outline} />
      {look.coat ? (
        <G>
          <Path d="M50 71 L42 100 M50 71 L58 100" {...outline} fill="none" />
          <Path d="M38 74 Q40 88 50 90 Q60 88 62 74" fill="none" stroke="#5A6478" strokeWidth={2.4} />
          <Circle cx={50} cy={91} r={3.2} fill="#9AA5B1" {...outline} />
        </G>
      ) : null}
      <Rect x={44} y={cy + 14} width={12} height={14} fill={skin} {...outline} />
      {/* Ears, then the head over them. */}
      <Circle cx={50 - r} cy={cy + 3} r={5} fill={skin} {...outline} />
      <Circle cx={50 + r} cy={cy + 3} r={5} fill={skin} {...outline} />
      <Ellipse cx={50} cy={cy} rx={r} ry={r + 2} fill={skin} {...outline} />
      <Hair kind={hair} color={hairColor} cy={cy} r={r} />
      {look.beard ? <Path d={`M${50 - r + 2} ${cy + 2} Q${50 - r + 4} ${cy + r + 8} 50 ${cy + r + 6} Q${50 + r - 4} ${cy + r + 8} ${50 + r - 2} ${cy + 2} Q50 ${cy + 14} ${50 - r + 2} ${cy + 2} Z`} fill={hairColor} {...outline} /> : null}
      <Face mood={mood} cy={cy} beard={!!look.beard} />
      {look.glasses ? (
        <G fill="none" stroke={INK} strokeWidth={2}>
          <Circle cx={42} cy={cy + 1} r={6} />
          <Circle cx={58} cy={cy + 1} r={6} />
          <Path d={`M48 ${cy + 1} L52 ${cy + 1}`} />
        </G>
      ) : null}
      <Hat kind={look.hat} cy={cy} r={r} />
    </G>
  );
}

function Hair({ kind, color, cy, r }: { kind: NonNullable<Look['hair']>; color: string; cy: number; r: number }) {
  const top = cy - r - 2;
  if (kind === 'bald') return <Path d={`M${50 - r} ${cy - 2} Q${50 - r} ${cy - 10} ${50 - r + 5} ${cy - 12} M${50 + r} ${cy - 2} Q${50 + r} ${cy - 10} ${50 + r - 5} ${cy - 12}`} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" />;
  if (kind === 'curly') {
    return (
      <G>
        {[-18, -9, 0, 9, 18].map((dx, i) => <Circle key={i} cx={50 + dx} cy={top + 5 + Math.abs(dx) * 0.35} r={8} fill={color} {...outline} />)}
        <Circle cx={50 - r + 2} cy={cy - 6} r={6} fill={color} {...outline} />
        <Circle cx={50 + r - 2} cy={cy - 6} r={6} fill={color} {...outline} />
      </G>
    );
  }
  if (kind === 'spiky') return <Path d={`M${50 - r} ${cy - 4} L${50 - r + 4} ${top - 2} L${50 - 8} ${top + 4} L50 ${top - 6} L${50 + 8} ${top + 4} L${50 + r - 4} ${top - 2} L${50 + r} ${cy - 4} Q50 ${cy - 14} ${50 - r} ${cy - 4} Z`} fill={color} {...outline} />;
  // Short hair is a cap of hair with a side parting; long, bun and ponytail start from it.
  const cap = <Path d={`M${50 - r - 1} ${cy + 2} Q${50 - r - 3} ${top - 3} 50 ${top - 2} Q${50 + r + 3} ${top - 3} ${50 + r + 1} ${cy + 2} Q${50 + r - 4} ${cy - 12} ${50 + 4} ${cy - 13} Q${50 - 8} ${cy - 6} ${50 - r - 1} ${cy + 2} Z`} fill={color} {...outline} />;
  if (kind === 'bun') return <G><Circle cx={50} cy={top - 5} r={9} fill={color} {...outline} />{cap}</G>;
  return cap;
}

function Face({ mood, cy, beard }: { mood: Mood; cy: number; beard: boolean }) {
  const ey = cy + 1;
  const eyes =
    mood === 'sleepy' ? <Path d={`M38 ${ey} Q42 ${ey + 3} 46 ${ey} M54 ${ey} Q58 ${ey + 3} 62 ${ey}`} fill="none" {...outline} />
    : mood === 'ouch' ? <Path d={`M38 ${ey - 3} L45 ${ey} L38 ${ey + 3} M62 ${ey - 3} L55 ${ey} L62 ${ey + 3}`} fill="none" {...outline} />
    : <G><Circle cx={42} cy={ey} r={2.8} fill={INK} /><Circle cx={58} cy={ey} r={2.8} fill={INK} /></G>;
  const my = cy + 11;
  const mouth =
    mood === 'happy' ? <Path d={`M41 ${my - 1} Q50 ${my + 9} 59 ${my - 1} Z`} fill="#B5413A" {...outline} />
    : mood === 'sad' || mood === 'sick' ? <Path d={`M43 ${my + 3} Q50 ${my - 3} 57 ${my + 3}`} fill="none" {...outline} />
    : mood === 'ouch' ? <Ellipse cx={50} cy={my + 1} rx={4} ry={3} fill="#B5413A" {...outline} />
    : mood === 'sleepy' ? <Ellipse cx={50} cy={my + 1} rx={3} ry={2.5} fill="#B5413A" {...outline} />
    : <Path d={`M43 ${my} Q50 ${my + 6} 57 ${my}`} fill="none" {...outline} />;
  return (
    <G>
      {beard ? null : <G><Circle cx={36} cy={cy + 8} r={3.5} fill={CHEEK} opacity={0.7} /><Circle cx={64} cy={cy + 8} r={3.5} fill={CHEEK} opacity={0.7} /></G>}
      {eyes}
      {mouth}
      {mood === 'sad' ? <Path d={`M60 ${ey + 4} Q58 ${ey + 9} 60 ${ey + 11} Q62 ${ey + 9} 60 ${ey + 4} Z`} fill="#7CC4F0" stroke="#3C8DBC" strokeWidth={1.2} /> : null}
    </G>
  );
}

function Hat({ kind, cy, r }: { kind: Look['hat']; cy: number; r: number }) {
  const top = cy - r - 2;
  if (kind === 'chef') {
    return (
      <G fill="#FFFFFF" {...outline}>
        <Circle cx={38} cy={top - 8} r={9} />
        <Circle cx={50} cy={top - 13} r={11} />
        <Circle cx={62} cy={top - 8} r={9} />
        <Rect x={33} y={top - 6} width={34} height={12} rx={3} />
      </G>
    );
  }
  if (kind === 'cap') {
    return (
      <G {...outline}>
        <Path d={`M${50 - r} ${top + 8} Q50 ${top - 12} ${50 + r} ${top + 8} Z`} fill="#2B4C7E" />
        <Path d={`M${50 - r - 2} ${top + 8} L${50 + r + 2} ${top + 8} L${50 + r - 2} ${top + 13} L${50 - r + 2} ${top + 13} Z`} fill="#1C2D4A" />
        <Circle cx={50} cy={top + 1} r={3} fill="#F2B43C" />
      </G>
    );
  }
  if (kind === 'grad') {
    return (
      <G {...outline}>
        <Path d={`M${50 - r + 4} ${top + 6} L${50 + r - 4} ${top + 6} L${50 + r - 6} ${top - 2} L${50 - r + 6} ${top - 2} Z`} fill="#2C2C3A" />
        <Path d={`M22 ${top - 4} L50 ${top - 14} L78 ${top - 4} L50 ${top + 5} Z`} fill="#2C2C3A" />
        <Path d={`M72 ${top - 2} L74 ${top + 14}`} stroke="#F2B43C" strokeWidth={2.4} />
      </G>
    );
  }
  if (kind === 'beanie') return <Path d={`M${50 - r - 1} ${top + 12} Q50 ${top - 18} ${50 + r + 1} ${top + 12} Z`} fill="#C9612F" {...outline} />;
  return null;
}

/** Ready-made looks for the family photos and the window. */
export const FAMILY: Record<'dad' | 'mum' | 'sibling' | 'child', Look> = {
  dad: { hair: 'short', hairColor: '#4A3426', outfit: '#3C7A5E', beard: true },
  mum: { hair: 'long', hairColor: '#7A4B2A', outfit: '#C9612F' },
  sibling: { hair: 'spiky', hairColor: '#5A3A22', outfit: '#F2B43C', child: true },
  child: { hair: 'ponytail', hairColor: '#8A5A33', outfit: '#E26D8C', child: true },
};
