// The tablet's microphone as raw 16 kHz, 16-bit PCM (expo-audio's audio stream). Nothing is written to disk (NFR-05).
import { AudioModule, requestRecordingPermissionsAsync } from 'expo-audio';
import { restoreAfterMic } from '../audio/session';
import type { MicSource } from './cloud';
import { SAMPLE_RATE } from './pcm';

/** Asked once: asking again on every press slows the start, and the child's first word with it. */
let allowed = false;

export const deviceMic: MicSource = {
  async start(onChunk) {
    if (!allowed) {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) throw new Error('Microphone permission was not given');
      allowed = true;
    }
    const stream = new AudioModule.AudioStream({ sampleRate: SAMPLE_RATE, channels: 1, encoding: 'int16' });
    const sub = stream.addListener('audioStreamBuffer', (b) => onChunk(new Int16Array(b.data), b.sampleRate));
    try {
      await stream.start();
    } catch (e) {
      sub.remove();
      stream.release();
      await restoreAfterMic();
      throw e;
    }
    return {
      async stop() {
        stream.stop();
        sub.remove();
        stream.release();
        // Otherwise the iPad stays record-only and nothing plays after the first turn.
        await restoreAfterMic();
      },
    };
  },
};
