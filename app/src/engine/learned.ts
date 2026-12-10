// What the speech service hears when this child says a phrase right (design doc §5, NFR-11). Recognisers mishear
// children consistently: one child's "Chamo-me Ana" might always come back as "xamo me ana". When an answer like
// that is confirmed as right, the game keeps it as an accepted version of the phrase for that child only, so they
// aren't asked to repeat themselves for the recogniser's sake. Only the words are kept, never audio (NFR-05).
//
// Confirmed means: Dad's hidden override after a miss, Dad's "they said it right" in the parent zone's speech check
// and calibration (trusted at once), or the same words twice on the third try, when any real attempt counts
// (learnt on the second time, so a one-off mumble never becomes an answer).

import type { AgeBand } from '../content/types';
import { closeness, isNumberWord, matchAttempt, type MatchTarget } from './match';
import { normalize } from './normalize';
import type { BeatAnswer } from './scene';

export type LearnHow = 'override' | 'check' | 'third-try';

export interface Heard {
  /** What the speech service heard, normalised. */
  heard: string;
  /** How many times it was confirmed. */
  count: number;
  /** Confirmed by Dad, so it counts from the first time. */
  trusted: boolean;
  at: number;
}

export interface LearnedPhrase {
  /** The phrase as the child was asked to say it, for the parent zone. */
  say: string;
  heard: Heard[];
}

/** One child's learned answers, by the normalised phrase. */
export type Learned = Record<string, LearnedPhrase>;

export const learnedKey = (childId: string) => `child:${childId}:learned`;

/** At most this many learned versions a phrase; the oldest go first. */
const PER_PHRASE = 6;
/** On the third try, at least this much of the phrase must have been heard to learn from it. */
const THIRD_TRY_CLOSENESS = 0.3;
/** Learned versions can be a little longer than the phrase ("olá chamo me ana"), not a whole other sentence. */
const EXTRA_WORDS = 3;

export function parseLearned(raw: string | null): Learned {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as Learned;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: Learned = {};
    for (const [k, p] of Object.entries(v)) {
      if (typeof p?.say !== 'string' || !Array.isArray(p.heard)) continue;
      const heard = p.heard.filter((h) => typeof h?.heard === 'string' && h.heard && typeof h.count === 'number');
      if (heard.length) out[k] = { say: p.say, heard };
    }
    return out;
  } catch {
    return {};
  }
}

/** The versions that count: confirmed by Dad, or heard twice on the third try. */
export const active = (p: LearnedPhrase | undefined): string[] => (p ? p.heard.filter((h) => h.trusted || h.count >= 2).map((h) => h.heard) : []);

/**
 * Learns what was heard for a phrase, if it's worth learning. Returns the same object when nothing changed.
 * `target` is the phrase's expected answer, to leave out what's already taken and anything nowhere near it.
 */
export function learn(l: Learned, say: string, transcript: string, how: LearnHow, target: MatchTarget, age: AgeBand, now = Date.now()): Learned {
  const heard = normalize(transcript);
  const key = normalize(say);
  if (!heard || !key) return l;
  const words = heard.split(' ');
  const phraseWords = key.split(' ');
  if (words.length > phraseWords.length + EXTRA_WORDS) return l;
  // A number carries the meaning ("tenho oito anos"), so a different one is never learned as right.
  if (words.some((w) => isNumberWord(w) && !phraseWords.includes(w))) return l;
  if (matchAttempt(heard, target, age) === 'got-it') return l;
  if (how === 'third-try' && closeness(heard, target, age) < THIRD_TRY_CLOSENESS) return l;

  const trusted = how !== 'third-try';
  const before = l[key]?.heard ?? [];
  const old = before.find((h) => h.heard === heard);
  const next = old
    ? before.map((h) => (h === old ? { ...h, count: h.count + 1, trusted: h.trusted || trusted, at: now } : h))
    : [...before, { heard, count: 1, trusted, at: now }];
  // Keep the newest, and Dad's over the third-try ones.
  const kept = [...next].sort((a, b) => Number(b.trusted) - Number(a.trusted) || b.at - a.at).slice(0, PER_PHRASE);
  return { ...l, [key]: { say, heard: kept } };
}

/** The beat's answers with this child's learned versions added to the expected one. */
export function withLearned(answers: BeatAnswer[], l: Learned, say: string | null): BeatAnswer[] {
  const extra = say ? active(l[normalize(say)]) : [];
  if (!extra.length || !answers.length) return answers;
  const [first, ...rest] = answers;
  return [{ ...first, target: { ...first.target, accept: [...first.target.accept, ...extra] } }, ...rest];
}

/** Forgets one learned version (from the parent zone), or the whole phrase when `heard` is left out. */
export function forget(l: Learned, key: string, heard?: string): Learned {
  const p = l[key];
  if (!p) return l;
  const rest = heard ? p.heard.filter((h) => h.heard !== heard) : [];
  const out = { ...l };
  if (rest.length) out[key] = { ...p, heard: rest };
  else delete out[key];
  return out;
}
