// When the child says the phrase right but with their own words in it: "Chamo-me João" for "Chamo-me Ana",
// "Tenho dez anos" for "Tenho oito anos". That's real Portuguese, so it counts, and the reply uses what they
// said ("Chamas-te João? Que nome bonito!") rather than correcting them back to the profile (design doc §3).

import type { AgeBand } from '../content/types';
import { isNumberWord, matchAttempt } from './match';
import { normalize, tokens } from './normalize';
import { fill, type TemplateVars } from './template';

/** The beat's answer before {name} and {age} are filled in. */
export interface SlotTemplates {
  accept: string[];
  recast: string | null;
}

export interface HeardInstead {
  slot: 'name' | 'age';
  /** What the child said in its place, as it should be shown and spoken: "João", "dez". */
  value: string;
  /** The beat's reply with that in it, or null if the beat has none. */
  recast: string | null;
}

/** Words that are part of saying your name or age, so never a name themselves. */
const NOT_NAMES = new Set('o a e eu sou me chamo chama chamas te nome meu minha de do da tenho anos ano ola sim nao gui'.split(' '));

/** Number words with their accents back, for the reply. Everything else is spelt the same without them. */
const ACCENTED: Record<string, string> = { tres: 'três' };

/**
 * Whether the child said one of the beat's answers with a different name or age in it. Only answers with words
 * around the slot count, so a lone "olá" is never taken as a name.
 */
export function heardInstead(transcript: string, templates: SlotTemplates, vars: TemplateVars, age: AgeBand): HeardInstead | null {
  const words = tokens(transcript);
  if (!words.length) return null;
  const shown = originalWords(transcript, words);

  for (const raw of templates.accept) {
    const pattern = tokens(fill(raw.replace(/\{(name|age)\}/g, '§$1§'), vars).replace(/§(name|age)§/g, '{$1}'));
    const slots = pattern.filter((w) => w === '{name}' || w === '{age}');
    if (slots.length !== 1 || pattern.length < 2) continue;
    const slot = slots[0] === '{name}' ? 'name' : 'age';
    const own = normalize(slot === 'name' ? vars.name : vars.ageWord);

    for (const [i, len] of candidates(words, slot, pattern)) {
      const said = words.slice(i, i + len).join(' ');
      if (said === own) continue;
      const target = pattern.map((w) => (w === `{${slot}}` ? said : w)).join(' ');
      if (matchAttempt(transcript, { accept: [target], keywords: [] }, age) !== 'got-it') continue;
      const value = slot === 'age' ? ACCENTED[said] ?? said : shown.slice(i, i + len).join(' ');
      const recast = templates.recast ? fill(templates.recast.replace(slot === 'name' ? /\{name\}/g : /\{age\}/g, value), vars) : null;
      return { slot, value, recast };
    }
  }
  return null;
}

/** Where in what was said a name (one or two words) or an age could be: [start, length]. */
function candidates(words: string[], slot: 'name' | 'age', pattern: string[]): [number, number][] {
  if (slot === 'age') return words.flatMap((w, i) => (isNumberWord(w) ? [[i, 1] as [number, number]] : []));
  const nameLike = (w: string) => !isNumberWord(w) && !NOT_NAMES.has(w) && !pattern.includes(w) && w.length >= 2;
  const out: [number, number][] = [];
  words.forEach((w, i) => {
    if (!nameLike(w)) return;
    out.push([i, 1]);
    if (i + 1 < words.length && nameLike(words[i + 1])) out.push([i, 2]);
  });
  // Longer names first, so "Maria João" isn't cut to "Maria".
  return out.sort((a, b) => b[1] - a[1]);
}

/**
 * The words as the recogniser wrote them ("João", not "joao"), lined up with the normalised ones. When they
 * can't be lined up, the normalised word with a capital letter.
 */
function originalWords(transcript: string, normalised: string[]): string[] {
  const raw = transcript.replace(/[-–—_/]/g, ' ').split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  if (raw.length === normalised.length && raw.every((w, i) => normalize(w) === normalised[i])) {
    return raw.map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  }
  return normalised.map((w) => w.charAt(0).toUpperCase() + w.slice(1));
}
