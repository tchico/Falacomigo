// A drawing by name, in place of the emoji the game used to show (pictures.ts says which names there are).
import type { ReactElement } from 'react';
import { G } from 'react-native-svg';
import { Art } from './kit';
import { FAMILY, Person, type Look, type Mood } from './people';
import { Basket, Boat, Bridge, Chair, Door, MapThing, PLACES, THINGS, type WherePlace, type WhereRel } from './things';

const DRAWINGS: Record<string, () => ReactElement> = {
  map: () => <G transform="translate(50 50) scale(2.4)"><MapThing /></G>,
  chair: Chair,
  boat: Boat,
  basket: Basket,
  door: Door,
  bridge: Bridge,
  dad: () => <Person look={FAMILY.dad} />,
  mum: () => <Person look={FAMILY.mum} />,
  sibling: () => <Person look={FAMILY.sibling} />,
  child: () => <Person look={FAMILY.child} />,
};

export const hasDrawing = (name: string) => name in DRAWINGS;

export function Drawing({ name, size }: { name: string; size: number }) {
  const draw = DRAWINGS[name];
  return draw ? <Art size={size} label={name}>{draw()}</Art> : null;
}

/** Someone from the content pack, by their look, with a mood. */
export function PersonDrawing({ look, mood, size }: { look: Look; mood?: Mood; size: number }) {
  return (
    <Art size={size}>
      <Person look={look} mood={mood} />
    </Art>
  );
}

/**
 * "Where is the map?": the place, with the thing on, under, in or behind it. Behind and in are drawn first so the
 * place covers part of the thing, the way it would look.
 */
export function WhereDrawing({ thing, where, place, size }: { thing: string; where: WhereRel; place: WherePlace; size: number }) {
  const p = PLACES[place];
  const Thing = THINGS[thing];
  const at = p.at[where];
  if (!Thing || !at) return null;
  const t = <G transform={`translate(${at[0]} ${at[1]}) scale(0.75)`}><Thing /></G>;
  const hidden = where === 'behind' || where === 'in';
  return (
    <Art size={size} label={`${thing} ${where} ${place}`}>
      {hidden ? t : null}
      {p.draw()}
      {hidden ? null : t}
    </Art>
  );
}

export const canDrawWhere = (thing: string, where: string, place: string) => !!THINGS[thing] && !!PLACES[place as WherePlace]?.at[where as WhereRel];
