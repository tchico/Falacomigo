// The real recogniser (FR-06, FR-07, NFR-01, NFR-02). It listens to the microphone, stops after 6 seconds or a pause,
// and sends the audio as a 16 kHz WAV to the proxy, which asks a pt-PT speech service what was said.
// If the proxy can't be reached in time, it reports how long the child spoke so the game can fall back (NFR-02).
// The audio only lives in memory for this one request (NFR-05).

import { DEFAULT_ENDPOINTER, Endpointer, encodeWav, louder, resample, rms, SAMPLE_RATE, toBase64 } from './pcm';
import { micProfile } from './profile';
import type { Listening, RecognitionRequest, RecognitionResult, SpeechRecognizer } from './types';

/** Where the microphone's audio comes from. The app uses expo-audio (mic.ts); tests use a fake. */
export interface MicSource {
  start(onChunk: (samples: Int16Array, sampleRate: number) => void): Promise<{ stop(): Promise<void> }>;
}

export interface ProxyConfig {
  url: string;
  /** Shared key the proxy expects, so it isn't an open door to the speech service. */
  appKey: string;
  /** Give up on the proxy after this long and use the offline fallback. */
  timeoutMs?: number;
}

/** Less voice than this is a cough or a tap, not an attempt, so it isn't worth sending. */
const MIN_VOICE_TO_SEND_MS = 250;
/** After the child lets go, listening stops once it has been quiet this long... */
const TAIL_QUIET_MS = 400;
/** ...or after this long at most. */
const TAIL_MAX_MS = 1_000;

export class CloudRecognizer implements SpeechRecognizer {
  readonly name = 'cloud';

  constructor(
    private readonly config: ProxyConfig,
    private readonly mic: MicSource,
    // Wrapped so fetch isn't called as a method of this object: browsers reject that ("Illegal invocation").
    private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init),
    private readonly now: () => number = () => Date.now(),
  ) {}

  listen(request: RecognitionRequest, onLevel?: (level: number) => void): Listening {
    const chunks: Int16Array[] = [];
    const voiceLevel = request.voiceLevel ?? micProfile().voiceLevel;
    const endpointer = new Endpointer({ ...DEFAULT_ENDPOINTER, ...(voiceLevel ? { voiceLevel } : {}), maxMs: request.maxDurationMs });
    let finish!: () => void;
    const ended = new Promise<void>((r) => (finish = r));
    let flowing!: () => void;
    const started = new Promise<void>((r) => (flowing = r));
    // NFR-01 is timed from the moment the child stops, which is also when the screen starts showing it's thinking.
    let stoppedAt = 0;
    void ended.then(() => (stoppedAt = this.now()));
    /** Set when the child lets go: listening carries on briefly for the end of the sentence. */
    let released = false;
    const t0 = this.now();
    const timing: { firstSoundMs?: number; releasedMs?: number; endedMs: number } = { endedMs: 0 };
    void ended.then(() => (timing.endedMs = this.now() - t0));

    const session = this.mic.start((raw, rate) => {
      timing.firstSoundMs ??= this.now() - t0;
      flowing();
      const samples = resample(raw, rate, SAMPLE_RATE);
      chunks.push(samples);
      const level = rms(samples);
      onLevel?.(level);
      if (endpointer.push(level, (samples.length / SAMPLE_RATE) * 1000)) finish();
      else if (released && endpointer.quietMs >= TAIL_QUIET_MS) finish();
    });

    const release = () => {
      if (released) return;
      released = true;
      timing.releasedMs = this.now() - t0;
      // Children let go on the last word. Unless they've already gone quiet, keep listening until they do,
      // for up to a second.
      if (endpointer.quietMs >= TAIL_QUIET_MS) finish();
      else setTimeout(finish, TAIL_MAX_MS);
    };

    const result = (async (): Promise<RecognitionResult> => {
      const mic = await session;
      await ended;
      await mic.stop();
      const voicedMs = endpointer.voicedMs;
      const levels = { chunks: endpointer.chunks, peak: endpointer.peak, noise: endpointer.chunks ? endpointer.noise : 0, voice: endpointer.voiceLevel };
      // Listen back (FR-29) and test sessions are the only times the audio is handed on.
      if (voicedMs < MIN_VOICE_TO_SEND_MS) return { transcript: '', voicedMs, levels, timing, ...(request.keepAudio ? { audio: encodeWav(chunks) } : {}) };
      const wav = encodeWav(louder(chunks));
      const audio = request.keepAudio ? { audio: wav } : {};
      try {
        const transcript = await this.send(wav, request);
        return { transcript, voicedMs, waitMs: this.now() - stoppedAt, levels, timing, ...audio };
      } catch (e) {
        console.warn('Speech service not reached, using the offline fallback', e);
        return { transcript: '', voicedMs, offline: true, waitMs: this.now() - stoppedAt, levels, timing, ...audio };
      }
    })();

    // If the mic never started, don't leave anyone waiting on the release.
    session.catch(() => {
      flowing();
      finish();
    });
    return { result, release, ended, started };
  }

  private async send(wav: Uint8Array, request: RecognitionRequest): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 5_000);
    try {
      const res = await this.fetchFn(this.config.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Key': this.config.appKey },
        body: JSON.stringify({ locale: request.locale, expected: request.expectedText, audio: toBase64(wav) }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`proxy ${res.status}`);
      const body = (await res.json()) as { transcript?: unknown };
      return typeof body.transcript === 'string' ? body.transcript : '';
    } finally {
      clearTimeout(timer);
    }
  }
}
