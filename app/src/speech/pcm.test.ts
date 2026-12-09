/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Endpointer, encodeWav, louder, resample, rms, toBase64 } from './pcm';

test('pcm: loudness is 0 for silence and higher for a louder signal', () => {
  assert.equal(rms(new Int16Array(160)), 0);
  assert.ok(rms(new Int16Array(160).fill(8000)) > rms(new Int16Array(160).fill(800)));
});

test('endpointer: keeps listening through silence before the child speaks', () => {
  const e = new Endpointer();
  for (let t = 0; t < 3000; t += 100) assert.equal(e.push(0, 100), false);
});

test('endpointer: stops after a pause once voice was heard, and counts the voice', () => {
  const e = new Endpointer();
  for (let t = 0; t < 1500; t += 100) assert.equal(e.push(0.1, 100), false);
  let stopped = false;
  for (let t = 0; t < 1200 && !stopped; t += 100) stopped = e.push(0, 100);
  assert.equal(stopped, true);
  assert.equal(e.voicedMs, 1500);
});

test('endpointer: stops at 6 seconds whatever happens (FR-06)', () => {
  const e = new Endpointer();
  let stopped = false;
  let t = 0;
  while (!stopped) { stopped = e.push(0.1, 100); t += 100; }
  assert.equal(t, 6000);
});

test('endpointer: quiet speech well above the room counts as voice, as on the iPad', () => {
  const e = new Endpointer();
  for (let t = 0; t < 300; t += 100) e.push(0.001, 100);
  for (let t = 0; t < 800; t += 100) e.push(0.01, 100);
  assert.equal(e.voicedMs, 800);
  assert.equal(e.chunks, 11);
  assert.equal(e.peak, 0.01);
  assert.equal(e.noise, 0.001);
});

test('endpointer: a steady noisy room is not voice, and the fixed level still is', () => {
  const e = new Endpointer();
  for (let t = 0; t < 1000; t += 100) e.push(0.008, 100);
  assert.equal(e.voicedMs, 0);
  e.push(0.03, 100);
  assert.equal(e.voicedMs, 100);
});

test('endpointer: near-silence never counts as voice, however quiet the room', () => {
  const e = new Endpointer();
  e.push(0.00005, 100);
  e.push(0.0004, 100);
  assert.equal(e.voicedMs, 0);
});

test('endpointer: hears a real iPad test session, a sentence at 0.001-0.0024 in a room at 0.0001', () => {
  // The 100 ms levels of "Este é o meu pai." from a test session (Expo Go, iOS 17.3), which was heard as nothing.
  const levels = [0.00008, 0.00011, 0.00022, 0.00091, 0.00054, 0.00211, 0.00128, 0.00242, 0.00024, 0.0009, 0.00092, 0.00026, 0.00012];
  const e = new Endpointer();
  for (const l of levels) e.push(l, 100);
  assert.equal(e.voicedMs, 700);
});

test('louder: turns a quiet recording up, at most 32 times, and leaves a loud one alone', () => {
  const quiet = louder([new Int16Array([100, -200]), new Int16Array([50])]);
  assert.deepEqual([...quiet[0], ...quiet[1]], [3200, -6400, 1600]);
  const mid = louder([new Int16Array([4000, -2000])]);
  assert.equal(Math.max(...mid[0].map(Math.abs)), 16384);
  const loud = [new Int16Array([20000, -30000])];
  assert.equal(louder(loud), loud);
  const silent = [new Int16Array(4)];
  assert.equal(louder(silent), silent);
});

test('wav: header describes 16 kHz mono 16-bit PCM', () => {
  const wav = encodeWav([new Int16Array([1, -1]), new Int16Array([2])]);
  const view = new DataView(wav.buffer);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...wav.slice(8, 12)), 'WAVE');
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(40, true), 6);
  assert.equal(view.getInt16(46, true), -1);
  assert.equal(wav.length, 50);
});

test('base64 matches Node for every padding length', () => {
  for (const n of [0, 1, 2, 3, 4, 5, 100]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37) % 256);
    assert.equal(toBase64(bytes), Buffer.from(bytes).toString('base64'));
  }
});

test('resample: 48 kHz down to 16 kHz keeps a third of the samples', () => {
  const src = Int16Array.from({ length: 480 }, (_, i) => i);
  const out = resample(src, 48000);
  assert.equal(out.length, 160);
  assert.equal(out[1], 3);
  assert.equal(resample(src, 16000), src);
});
