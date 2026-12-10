// How the microphone behaves for the child who's playing, set when a child is picked (like the voice volume).
// "hold": hold the button while talking. "tap": tap once, and listening stops by itself on a pause.
// voiceLevel comes from the calibration in the parent zone: the loudness that counts as this child's voice on this
// tablet. Without one, the recogniser's own default and room-noise rule apply (pcm.ts).

export type TalkMode = 'hold' | 'tap';

export interface MicProfile {
  talkMode: TalkMode;
  voiceLevel?: number;
}

let profile: MicProfile = { talkMode: 'hold' };

export function setMicProfile(p: MicProfile): void {
  profile = { ...p };
}

export const micProfile = (): MicProfile => profile;

/** The calibration result for one child, saved in the settings table. */
export const calibrationKey = (childId: string) => `child:${childId}:mic`;

export interface Calibration {
  voiceLevel: number;
  /** When it was made, ms since 1970. */
  at: number;
}

export function parseCalibration(raw: string | null): Calibration | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Partial<Calibration>;
    return typeof c.voiceLevel === 'number' && c.voiceLevel > 0 && c.voiceLevel <= 0.05 ? { voiceLevel: c.voiceLevel, at: typeof c.at === 'number' ? c.at : 0 } : null;
  } catch {
    return null;
  }
}

/** Takes needed before a calibration can be made. */
export const CALIBRATION_TAKES = 3;

/**
 * The voice level for a child from their calibration takes: each take's average voice loudness and the room's.
 * A bit under their typical voice, so their quieter syllables count, but well clear of the room, so the game can
 * still tell when they've stopped. Never above the usual default, so calibrating never makes the game deafer.
 */
export function calibrate(takes: { voice: number; noise: number }[]): number | null {
  const ok = takes.filter((t) => t.voice > 0);
  if (ok.length < CALIBRATION_TAKES) return null;
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const level = Math.max(0.4 * median(ok.map((t) => t.voice)), 2.5 * median(ok.map((t) => t.noise)));
  return Math.min(0.02, Math.max(0.0005, Math.round(level * 100000) / 100000));
}
