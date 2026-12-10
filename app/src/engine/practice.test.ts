/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getUnit, units } from '../content';
import { newProgress } from './ladder';
import { buildPractice, PRACTICE_SIZE } from './practice';
import { buildScene } from './scene';

const ana = { id: 'c1', name: 'Ana', age: 8 as const, ageWord: 'oito', sibling: 'Tomás', avatar: '🦊' };
const intro = { line: 'Treino!', en: 'Practice!' };
const unit = getUnit('unit-04');
const scene = unit.scenes[1];
const scenePhrases = new Set(buildScene(unit, scene.id, ana).filter((b) => b.target).map((b) => b.phrase!.id));

test('treino: every phrase of the scene, then the scene again to fill the round, all spoken', () => {
  const round = buildPractice(units, unit, scene.id, ana, {}, '2026-12-10', intro);
  assert.equal(round[0].line, 'Treino!');
  const turns = round.slice(1);
  assert.equal(turns.length, PRACTICE_SIZE);
  assert.ok(turns.every((b) => b.target && !b.freeReply && !b.cliffhanger), 'only the phrase counts: no smart replies');
  for (const id of scenePhrases) assert.ok(turns.some((b) => b.phrase!.id === id), `${id} is practised`);
  const said = turns.map((b) => b.phrase!.id);
  assert.ok(said.length > new Set(said).size, 'some phrases come twice');
  for (let i = 1; i < said.length; i++) assert.notEqual(said[i], said[i - 1], 'never the same twice in a row');
  assert.equal(new Set(turns.map((b) => b.id)).size, turns.length, 'unique ids');
});

test('treino: mixes in the older phrases the child found hardest', () => {
  const earlier = buildScene(unit, unit.scenes[0].id, ana).filter((b) => b.target).map((b) => b.phrase!.id);
  const progress = Object.fromEntries(earlier.map((id, i) => [id, { ...newProgress(id, 1), successes: 5, failures: i === 1 ? 6 : 0 }]));
  const turns = buildPractice(units, unit, scene.id, ana, progress, '2026-12-10', intro).slice(1);
  assert.ok(turns.some((b) => b.phrase!.id === earlier[1]), 'the hardest one comes back');
  assert.ok(turns.filter((b) => !scenePhrases.has(b.phrase!.id)).length <= 2);
});

test('treino: the same round within a day, a different order another day', () => {
  const ids = (day: string) => buildPractice(units, unit, scene.id, ana, {}, day, intro).map((b) => b.id).join();
  assert.equal(ids('2026-12-10'), ids('2026-12-10'));
  assert.ok(['2026-12-11', '2026-12-12', '2026-12-13'].some((d) => ids(d) !== ids('2026-12-10')));
});

test('treino: every scene in the game gets a round for both children', () => {
  for (const kid of [ana, { ...ana, id: 'c2', age: 6 as const, ageWord: 'seis' }]) {
    for (const u of units) for (const s of u.scenes) assert.ok(buildPractice(units, u, s.id, kid, {}, '2026-12-10', intro).length > 3, `${u.id}/${s.id} age ${kid.age}`);
  }
});
