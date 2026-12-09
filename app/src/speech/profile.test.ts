/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calibrate, parseCalibration } from './profile';

test('calibration: a quiet iPad voice gets a level under it, well clear of the room', () => {
  const takes = [0.011, 0.012, 0.01, 0.013].map((voice) => ({ voice, noise: 0.001 }));
  assert.equal(calibrate(takes), 0.0048);
});

test('calibration: a noisy room keeps the level above the noise', () => {
  assert.equal(calibrate([1, 2, 3].map(() => ({ voice: 0.01, noise: 0.004 }))), 0.01);
});

test('calibration: never deafer than the default, never below the floor', () => {
  assert.equal(calibrate([1, 2, 3].map(() => ({ voice: 0.2, noise: 0.001 }))), 0.02);
  assert.equal(calibrate([1, 2, 3].map(() => ({ voice: 0.002, noise: 0.0001 }))), 0.0008);
  assert.equal(calibrate([1, 2, 3].map(() => ({ voice: 0.0002, noise: 0.00001 }))), 0.0005);
});

test('calibration: needs three takes with voice in them', () => {
  assert.equal(calibrate([{ voice: 0.01, noise: 0.001 }, { voice: 0, noise: 0.001 }, { voice: 0.01, noise: 0.001 }]), null);
});

test('calibration: saved values are checked when read back', () => {
  assert.deepEqual(parseCalibration(JSON.stringify({ voiceLevel: 0.005, at: 3 })), { voiceLevel: 0.005, at: 3 });
  assert.equal(parseCalibration(JSON.stringify({ voiceLevel: 3 })), null);
  assert.equal(parseCalibration('nope'), null);
});
