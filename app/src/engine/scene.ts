// Builds a playable scene for one child: filters beats by age and fills in their name, age and sibling.

import type { AgeBand, Beat, ChildProfile, Phrase, Unit } from '../content/types';
import { fill, fillEn } from './template';
import type { MatchTarget } from './match';
import type { SlotTemplates } from './slots';

export interface PlayableBeat {
  id: string;
  /** The unit the beat comes from. A warm-up mixes beats from several units (FR-15). */
  unitId: string;
  speaker: string;
  line: string;
  /** What the voice should say for the line, when it differs from what's shown. */
  lineSpoken?: string;
  lineEn?: string;
  /** null for story beats that just need a tap. */
  phrase: Phrase | null;
  /** The phrase as the child should say it, e.g. "Chamo-me Ana." */
  modelText: string | null;
  /** True when the beat has its own model line, so Dad's clip for the phrase doesn't fit it. */
  ownModel: boolean;
  target: MatchTarget | null;
  recast: string | null;
  /** The expected answer before {name} and {age} are filled in, for a child who says their own (see slots.ts). */
  templates: SlotTemplates | null;
  /** Every answer the beat takes, the expected one first, each with the character's reply. Empty for story beats. */
  answers: BeatAnswer[];
  /** Off-script answers may get a smart reply (see speech/smartReply.ts): every question, unless the beat says not. */
  freeReply: boolean;
  /** Picture name from the content, e.g. "food:bread-soup-fish". */
  image?: string;
  cliffhanger: boolean;
}

export interface BeatAnswer {
  target: MatchTarget;
  recast: string | null;
}

const forAge = (beat: Beat, age: AgeBand) => !beat.ages || beat.ages.includes(age);

export function buildScene(unit: Unit, sceneId: string, child: ChildProfile): PlayableBeat[] {
  const scene = unit.scenes.find((s) => s.id === sceneId);
  if (!scene) throw new Error(`Unknown scene ${sceneId} in ${unit.id}`);
  const f = (t: string) => fill(t, child);

  return scene.beats.filter((b) => forAge(b, child.age)).map((b) => {
    const phrase = b.expect ? unit.phrases.find((p) => p.id === b.expect) ?? null : null;
    if (b.expect && !phrase) throw new Error(`Beat ${sceneId}/${b.id} expects unknown phrase ${b.expect}`);
    const target = phrase ? { accept: (b.accept ?? phrase.accept).map(f), keywords: (b.keywords ?? phrase.keywords).map(f) } : null;
    const recast = b.recast ? f(b.recast) : null;
    return {
      id: b.id,
      unitId: unit.id,
      speaker: b.say.speaker,
      line: f(b.say.text),
      lineSpoken: b.say.spoken ? f(b.say.spoken) : undefined,
      lineEn: b.say.en ? fillEn(b.say.en, child) : undefined,
      phrase,
      modelText: phrase ? f(b.model ?? firstOption(phrase.text)) : null,
      ownModel: !!b.model,
      target,
      recast,
      templates: phrase ? { accept: b.accept ?? phrase.accept, recast: b.recast ?? null } : null,
      answers: target
        ? [{ target, recast }, ...(b.answers ?? []).map((a) => ({ target: { accept: a.accept.map(f), keywords: [] }, recast: f(a.recast) }))]
        : [],
      freeReply: b.freeReply ?? isQuestion(b.say.text),
      image: b.image,
      cliffhanger: !!b.cliffhanger,
    };
  });
}

/** Whether a line ends by asking something, so the child may well answer off the script. */
export const isQuestion = (line: string) => /\?\s*$/.test(line.trim());

/** "Bom dia! / Boa tarde!" → "Bom dia!" — the first option is used as the spoken model. */
export function firstOption(text: string): string {
  return text.split(' / ')[0].trim();
}
