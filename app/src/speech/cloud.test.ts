/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CloudRecognizer, type MicSource } from './cloud';

const request = { locale: 'pt-PT' as const, expectedText: 'Olá!', maxDurationMs: 6000 };
const loud = () => new Int16Array(1600).fill(6000); // 100 ms of voice at 16 kHz
const quiet = () => new Int16Array(1600);

/** A microphone that plays a script of 100 ms chunks, then waits to be stopped. */
function fakeMic(script: Int16Array[]): MicSource & { stopped: boolean } {
  const mic = {
    stopped: false,
    async start(onChunk: (s: Int16Array, rate: number) => void) {
      setTimeout(() => { for (const c of script) onChunk(c, 16000); }, 0);
      return { stop: async () => { mic.stopped = true; } };
    },
  };
  return mic;
}

const okFetch = (transcript: string, seen: unknown[] = []) =>
  (async (_url: string, init: RequestInit) => {
    seen.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ transcript }), { status: 200 });
  }) as unknown as typeof fetch;

test('cloud: stops on a pause after speech and returns the transcript', async () => {
  const seen: { expected: string; audio: string }[] = [];
  const mic = fakeMic([...Array(10)].map(loud).concat([...Array(12)].map(quiet)));
  const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, mic, okFetch('olá gui', seen));
  const { waitMs, levels, timing: _t, ...result } = await r.listen(request).result;
  assert.deepEqual(result, { transcript: 'olá gui', voicedMs: 1000 });
  assert.equal(levels?.chunks, 22);
  assert.equal(typeof waitMs, 'number');
  assert.equal(mic.stopped, true);
  assert.equal(seen[0].expected, 'Olá!');
  assert.ok(seen[0].audio.startsWith('UklGR'), 'sends a base64 WAV');
});

test('cloud: says when listening ends, then times the wait for the answer from there (NFR-01, NFR-12)', async () => {
  let clock = 1000;
  let answer!: () => void;
  const fetchFn = (() => new Promise<Response>((r) => (answer = () => r(new Response(JSON.stringify({ transcript: 'ola' })))))) as unknown as typeof fetch;
  const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, fakeMic([...Array(5)].map(loud).concat([...Array(12)].map(quiet))), fetchFn, () => clock);
  const l = r.listen(request);
  let done = false;
  void l.result.then(() => (done = true));
  await l.ended;
  assert.equal(done, false, 'ended comes before the answer');
  await new Promise((t) => setTimeout(t, 5));
  clock += 1400;
  answer();
  assert.equal((await l.result).waitMs, 1400);
});

test('cloud: letting go of the button stops listening', async () => {
  const mic = fakeMic([loud(), loud(), loud()]);
  const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, mic, okFetch('ola'));
  const l = r.listen(request);
  setTimeout(() => l.release(), 20);
  assert.equal((await l.result).voicedMs, 300);
});

/** A microphone that sends one 100 ms chunk every few real milliseconds, like a live one. */
function liveMic(script: Int16Array[], everyMs = 5): MicSource {
  return {
    async start(onChunk: (s: Int16Array, rate: number) => void) {
      let i = 0;
      const timer = setInterval(() => (i < script.length ? onChunk(script[i++], 16000) : clearInterval(timer)), everyMs);
      return { stop: async () => clearInterval(timer) };
    },
  };
}

test('cloud: letting go on the last word keeps listening until the child goes quiet', async () => {
  const script = [...[...Array(6)].map(loud), ...[...Array(20)].map(quiet)];
  const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, liveMic(script), okFetch('ola'));
  const l = r.listen(request);
  // Let go after three loud chunks: three more words' worth still come in.
  setTimeout(() => l.release(), 17);
  const result = await l.result;
  assert.equal(result.voicedMs, 600);
  // Stopped after 400 ms of quiet, not at the end of the script.
  assert.ok(result.levels!.chunks <= 11, `stopped after ${result.levels!.chunks} chunks`);
});

test('cloud: letting go after going quiet stops straight away', async () => {
  const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, fakeMic([loud(), loud(), quiet(), quiet(), quiet(), quiet(), quiet()]), okFetch('ola'));
  const l = r.listen(request);
  const t0 = Date.now();
  setTimeout(() => l.release(), 20);
  await l.result;
  assert.ok(Date.now() - t0 < 500);
});

test('cloud: says when sound is really coming in', async () => {
  let send!: () => void;
  const mic: MicSource = {
    async start(onChunk) {
      send = () => onChunk(loud(), 16000);
      return { stop: async () => {} };
    },
  };
  const l = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, mic, okFetch('ola')).listen(request);
  let started = false;
  void l.started.then(() => (started = true));
  await new Promise((t) => setTimeout(t, 10));
  assert.equal(started, false, 'not before the first sound');
  send();
  await l.started;
  l.release();
});

test('cloud: a calibrated voice level replaces the default', async () => {
  // A voice at 0.012 in a room as loud as it, so only the calibrated level can hear it.
  const voice = () => new Int16Array(1600).map((_, i) => (i % 2 ? 400 : -400));
  const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, fakeMic([...Array(5)].map(voice)), okFetch('ola'));
  const plain = r.listen(request);
  setTimeout(() => plain.release(), 20);
  assert.equal((await plain.result).voicedMs, 0);
  const tuned = r.listen({ ...request, voiceLevel: 0.01 });
  setTimeout(() => tuned.release(), 20);
  assert.equal((await tuned.result).voicedMs, 500);
});

test('cloud: silence is not sent to the service', async () => {
  let calls = 0;
  const fetchFn = (async () => { calls++; return new Response('{}'); }) as unknown as typeof fetch;
  const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, fakeMic([quiet(), quiet()]), fetchFn);
  const l = r.listen(request);
  setTimeout(() => l.release(), 20);
  const { levels, timing, ...result } = await l.result;
  assert.deepEqual(result, { transcript: '', voicedMs: 0 });
  assert.equal(typeof timing?.releasedMs, 'number');
  assert.deepEqual(levels, { chunks: 2, peak: 0, noise: 0, voice: 0 });
  assert.equal(calls, 0);
});

test('cloud: a quiet microphone with no automatic gain, like the iPad\'s, is still heard and turned up', async () => {
  const seen: { audio: string }[] = [];
  // Room noise around 0.001 and a voice around 0.012: below the fixed 0.02, well above the room.
  const room = () => new Int16Array(1600).map((_, i) => (i % 2 ? 33 : -33));
  const voice = () => new Int16Array(1600).map((_, i) => (i % 2 ? 400 : -400));
  const mic = fakeMic([room(), room(), ...[...Array(8)].map(voice), ...[...Array(12)].map(room)]);
  const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, mic, okFetch('ola', seen));
  const result = await r.listen(request).result;
  assert.equal(result.voicedMs, 800);
  assert.equal(result.transcript, 'ola');
  const wav = Uint8Array.from(atob(seen[0].audio), (c) => c.charCodeAt(0));
  const view = new DataView(wav.buffer);
  let peak = 0;
  for (let o = 44; o < wav.length; o += 2) peak = Math.max(peak, Math.abs(view.getInt16(o, true)));
  assert.ok(peak >= 3000, `sent turned up, peak ${peak}`);
});

test('cloud: no connection falls back with the length of the voice (NFR-02)', async () => {
  const fetchFn = (async () => { throw new TypeError('Network request failed'); }) as unknown as typeof fetch;
  const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, fakeMic([...Array(12)].map(loud).concat([...Array(12)].map(quiet))), fetchFn);
  const { waitMs, levels: _levels, timing: _t, ...result } = await r.listen(request).result;
  assert.deepEqual(result, { transcript: '', voicedMs: 1200, offline: true });
  assert.equal(typeof waitMs, 'number', 'a failed wait is timed too');
});

test('cloud: a slow proxy counts as offline', async () => {
  const fetchFn = ((_u: string, init: RequestInit) =>
    new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
  const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k', timeoutMs: 30 }, fakeMic([...Array(5)].map(loud).concat([...Array(12)].map(quiet))), fetchFn);
  assert.equal((await r.listen(request).result).offline, true);
});

test('cloud: the default fetch works when called detached, as browsers require', async () => {
  const realFetch = globalThis.fetch;
  let thisArg: unknown = 'unset';
  globalThis.fetch = (function (this: unknown) {
    thisArg = this;
    return Promise.resolve(new Response(JSON.stringify({ transcript: 'ola' })));
  }) as unknown as typeof fetch;
  try {
    const r = new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, fakeMic([...Array(5)].map(loud).concat([...Array(12)].map(quiet))));
    assert.equal((await r.listen(request).result).transcript, 'ola');
    assert.notEqual(thisArg, r, 'fetch must not be called with the recogniser as this');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('cloud: hands the audio back only when listen back is on (FR-29)', async () => {
  const script = () => [...Array(10)].map(loud).concat([...Array(12)].map(quiet));
  const on = await new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, fakeMic(script()), okFetch('olá')).listen({ ...request, keepAudio: true }).result;
  assert.ok(on.audio && on.audio.length > 44, 'a WAV to play back');
  const off = await new CloudRecognizer({ url: 'https://proxy', appKey: 'k' }, fakeMic(script()), okFetch('olá')).listen(request).result;
  assert.equal('audio' in off, false);
});
