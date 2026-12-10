/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getUnit } from '../content';
import { matchAnswer } from './match';
import { active, forget, learn, parseLearned, withLearned, type Learned } from './learned';
import { buildScene } from './scene';

const ana = { id: 'c1', name: 'Ana', age: 8 as const, ageWord: 'oito', sibling: 'Tomás', avatar: '🦊' };
const beats = buildScene(getUnit('unit-01'), getUnit('unit-01').scenes[0].id, ana);
const nameBeat = beats.find((b) => b.phrase?.id === 'P03')!;
const ageBeat = beats.find((b) => b.phrase?.id === 'P05')!;
const say = nameBeat.modelText!;
const target = nameBeat.target!;

test('learned: Dad\'s override teaches the game what it heard, for this child', () => {
  // A mishearing the game doesn't take today.
  assert.equal(matchAnswer('tramo me hannah', nameBeat.answers, 8).result, 'not-heard');
  const l = learn({}, say, 'Tramo-me Hannah!', 'override', target, 8);
  assert.deepEqual(active(l['chamo me ana']), ['tramo me hannah']);
  assert.equal(matchAnswer('tramo me hannah', withLearned(nameBeat.answers, l, say), 8).result, 'got-it');
  // Other beats are left alone.
  assert.equal(withLearned(ageBeat.answers, l, ageBeat.modelText), ageBeat.answers);
});

test('learned: the third try only counts once the same words come back twice', () => {
  let l: Learned = learn({}, say, 'tramo-me Hannah', 'third-try', target, 8);
  assert.deepEqual(active(l['chamo me ana']), []);
  l = learn(l, say, 'Tramo me hannah.', 'third-try', target, 8);
  assert.deepEqual(active(l['chamo me ana']), ['tramo me hannah']);
});

test('learned: nothing far from the phrase, too long, empty or already taken is learned', () => {
  const none: Learned = {};
  assert.equal(learn(none, say, 'banana', 'third-try', target, 8), none, 'nowhere near the phrase');
  assert.equal(learn(none, say, 'eu gosto muito de jogar a bola no jardim', 'override', target, 8), none, 'a whole other sentence');
  assert.equal(learn(none, say, '  ', 'override', target, 8), none);
  assert.equal(learn(none, say, 'Chamo-me Ana', 'override', target, 8), none, 'already taken');
});

test('learned: a different number is never learned as right', () => {
  const none: Learned = {};
  assert.equal(learn(none, ageBeat.modelText!, 'tenho 7 anos', 'override', ageBeat.target!, 8), none);
});

test('learned: keeps a few per phrase, Dad\'s first, and can forget', () => {
  let l: Learned = {};
  for (let i = 0; i < 8; i++) l = learn(l, say, `tramo ${'bcdfghjk'[i]}annah`, 'override', target, 8, i);
  assert.equal(l['chamo me ana'].heard.length, 6);
  assert.equal(l['chamo me ana'].heard[0].heard, 'tramo kannah', 'newest first');
  l = forget(l, 'chamo me ana', 'tramo kannah');
  assert.equal(l['chamo me ana'].heard.length, 5);
  assert.deepEqual(forget(l, 'chamo me ana'), {});
});

test('learned: survives a round trip, and broken data reads as nothing', () => {
  const l = learn({}, say, 'tramo me hannah', 'check', target, 8);
  assert.deepEqual(parseLearned(JSON.stringify(l)), l);
  assert.deepEqual(parseLearned('not json'), {});
  assert.deepEqual(parseLearned('[1,2]'), {});
});
