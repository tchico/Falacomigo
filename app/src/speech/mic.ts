// The tablet's microphone as raw 16 kHz, 16-bit PCM (expo-audio's audio stream). Nothing is written to disk (NFR-05).
import { AudioModule, requestRecordingPermissionsAsync, setIsAudioActiveAsync } from 'expo-audio';
import { restoreAfterMic } from '../audio/session';
import type { MicSource } from './cloud';
import { SAMPLE_RATE } from './pcm';
import { logEntry } from './testLog';

/** Asked once: asking again on every press slows the start, and the child's first word with it. */
let allowed = false;

/**
 * A working stream delivers its first sound within a few hundred milliseconds. A test session on an iPad had three
 * turns in a row where a stream started without error and delivered nothing, so after this long it's started again
 * from a fresh audio session.
 */
const FIRST_SOUND_MS = 1000;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const deviceMic: MicSource = {
  async start(onChunk) {
    if (!allowed) {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) throw new Error('Microphone permission was not given');
      allowed = true;
    }
    for (let attempt = 1; ; attempt++) {
      const t0 = Date.now();
      let heard = false;
      const stream = new AudioModule.AudioStream({ sampleRate: SAMPLE_RATE, channels: 1, encoding: 'int16' });
      const sub = stream.addListener('audioStreamBuffer', (b) => {
        heard = true;
        onChunk(new Int16Array(b.data), b.sampleRate);
      });
      const close = async () => {
        stream.stop();
        sub.remove();
        stream.release();
        // Otherwise the iPad stays record-only and nothing plays after the first turn.
        await restoreAfterMic();
      };
      try {
        await stream.start();
      } catch (e) {
        await close();
        throw e;
      }
      for (let waited = 0; !heard && waited < FIRST_SOUND_MS; waited += 50) await wait(50);
      if (heard || attempt === 2) {
        if (!heard) logEntry({ kind: 'mic-silent', attempt, sampleRate: stream.sampleRate, channels: stream.channels });
        return { stop: close };
      }
      // Started, but no sound: give the audio session a clean start and try once more.
      logEntry({ kind: 'mic-restart', afterMs: Date.now() - t0, sampleRate: stream.sampleRate, channels: stream.channels, streaming: stream.isStreaming });
      await close();
      await setIsAudioActiveAsync(false).catch(() => {});
      await setIsAudioActiveAsync(true).catch(() => {});
    }
  },
};
