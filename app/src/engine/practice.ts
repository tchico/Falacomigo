// "Treino": a quick-fire practice round after each scene (design doc §2; play-testing asked for Duolingo-style
// repetition). The scene's phrases come back in a new order, then a couple the child has found harder from before,
// then the scene's first few again, so each one is said at least twice in a row of a few minutes. Every turn is the
// phrase itself: no smart replies here, and nothing to skip. Each is asked the way it was met, picture and all.

import type { ChildProfile, Unit } from '../content/types';
import type { PhraseProgress } from './ladder';
import { buildScene, type PlayableBeat } from './scene';

/** Turns in a round, besides Gui's opening line. */
export const PRACTICE_SIZE = 8;
/** Older phrases mixed in. */
export const PRACTICE_OLDER = 2;
/** Fewer turns than this and there's no round. */
const PRACTICE_MIN = 3;

/** A small seeded shuffle, so a round is the same if it's built twice in a day but differs between days. */
function shuffled<T>(xs: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    const j = (h >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The spoken beats of a scene for this child, one per phrase. */
function phraseBeats(unit: Unit, sceneId: string, child: ChildProfile): PlayableBeat[] {
  const seen = new Set<string>();
  return buildScene(unit, sceneId, child).filter((b) => b.target && b.phrase && !seen.has(b.phrase.id) && seen.add(b.phrase.id));
}

/** How hard a phrase has been: more failures than successes first. Never-tried phrases aren't "older". */
const difficulty = (p: PhraseProgress) => (p.failures + 1) / (p.successes + 1);

export function buildPractice(
  units: Unit[],
  unit: Unit,
  sceneId: string,
  child: ChildProfile,
  progress: Record<string, PhraseProgress>,
  day: string,
  intro: { line: string; en?: string },
): PlayableBeat[] {
  const fresh = shuffled(phraseBeats(unit, sceneId, child), `${sceneId}/${day}`);
  const inScene = new Set(fresh.map((b) => b.phrase!.id));

  // Older phrases this child has met: this unit's other scenes first, then earlier units, hardest first.
  const reached = units.slice(0, Math.max(1, units.findIndex((u) => u.id === unit.id) + 1));
  const older: PlayableBeat[] = [];
  for (const u of [unit, ...reached.filter((u) => u.id !== unit.id).reverse()]) {
    for (const s of u.scenes) {
      if (u.id === unit.id && s.id === sceneId) continue;
      for (const b of phraseBeats(u, s.id, child)) {
        const p = progress[b.phrase!.id];
        if (p && !inScene.has(b.phrase!.id) && !older.some((o) => o.phrase!.id === b.phrase!.id)) older.push(b);
      }
    }
  }
  older.sort((a, b) => difficulty(progress[b.phrase!.id]) - difficulty(progress[a.phrase!.id]));

  const picked = [...fresh.slice(0, PRACTICE_SIZE), ...older.slice(0, PRACTICE_OLDER)].slice(0, PRACTICE_SIZE);
  // The scene's phrases again, in another order, to fill the round: the repetition is the point.
  const again = shuffled(fresh, `${sceneId}/${day}/again`).filter((b) => b.phrase!.id !== picked[picked.length - 1]?.phrase!.id);
  while (picked.length < PRACTICE_SIZE && again.length) picked.push(again.shift()!);
  if (picked.length < PRACTICE_MIN) return [];

  const opening: PlayableBeat = {
    id: 'treino-intro',
    unitId: unit.id,
    speaker: 'gui',
    line: intro.line,
    lineEn: intro.en,
    phrase: null,
    modelText: null,
    ownModel: false,
    target: null,
    recast: null,
    templates: null,
    answers: [],
    freeReply: false,
    cliffhanger: false,
  };
  return [opening, ...picked.map((b, i) => ({ ...b, id: `treino-${i}-${b.id}`, freeReply: false, cliffhanger: false }))];
}
