// Pictures for beats (FR-04): "food:bread-soup-fish" is a bread, a soup and a fish. Each name is drawn (ui/drawings)
// where there's a drawing for it, otherwise its emoji stands in until there is one.
// Family photos ("photo:dad") will come from the parent zone later; a drawn figure stands in for now.

const EMOJI: Record<string, string> = {
  bread: '🍞', soup: '🍲', fish: '🐟', water: '💧', milk: '🥛', octopus: '🐙', biscuit: '🍪', plate: '🍽️',
  ball: '⚽', bucket: '🪣', icecream: '🍦',
  map: '🗺️', chair: '🪑', boat: '⛵', basket: '🧺', door: '🚪', bridge: '🌉',
  left: '⬅️', right: '➡️', straight: '⬆️',
  ticket: '🎫', train: '🚆', seagull: '🐦', cow: '🐄', horse: '🐴', sandwich: '🥪',
  chicken: '🐔', donkey: '🐴', dog: '🐶', egg: '🥚', cake: '🍰', fire: '🔥',
  head: '🤕', tummy: '🤢', foot: '🦶', medicine: '🥄', happy: '😊', sad: '😢', sleepy: '😴', guitar: '🎸',
  dad: '👨', mum: '👩', sibling: '🧒', child: '🙂',
};

export type Where = 'under' | 'on' | 'in' | 'behind';

/** The emoji standing in for a picture name, until it's drawn. */
export const emojiFor = (name: string): string => EMOJI[name] ?? '';

/**
 * A "where is it?" picture (Unit 4): "where:map-under-chair" is the map drawn under the chair, by name. Null for
 * other pictures.
 */
export function whereFor(image: string | undefined): { thing: string; where: Where; place: string } | null {
  const [kind, names = ''] = (image ?? '').split(':');
  if (kind !== 'where') return null;
  const [thing, where, place] = names.split('-');
  if (!EMOJI[thing] || !EMOJI[place] || !['under', 'on', 'in', 'behind'].includes(where)) return null;
  return { thing, where: where as Where, place };
}

/** The picture names in an image: "food:bread-soup-fish" → bread, soup, fish. */
export function pictureNames(image: string | undefined): string[] {
  if (!image) return [];
  const [, names = ''] = image.split(':');
  return names.split('-').filter((n) => !!EMOJI[n]);
}

export const pictureFor = (image: string | undefined): string[] => pictureNames(image).map(emojiFor);
