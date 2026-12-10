/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getUnit, units } from '../content';
import { buildScene, isQuestion } from './scene';

const ana = { id: 'c1', name: 'Ana', age: 8 as const, ageWord: 'oito', sibling: 'Tomás', avatar: '🦊' };

test('scene: a question may get a smart reply to an off-script answer, other lines not', () => {
  assert.equal(isQuestion('Onde estou? Isto é Lisboa?'), true);
  assert.equal(isQuestion('Olá! Como te chamas? '), true);
  assert.equal(isQuestion('Olha! Quem são aqueles na janela?'), true);
  assert.equal(isQuestion('Diz olá ao Gui!'), false);
  const beats = buildScene(getUnit('unit-01'), getUnit('unit-01').scenes[0].id, ana);
  const asking = beats.find((b) => b.phrase?.id === 'P03')!;
  assert.equal(asking.freeReply, true, '"Como te chamas?"');
});

test('scene: a beat can turn smart replies off with freeReply: false', () => {
  const unit = structuredClone(getUnit('unit-01'));
  const beat = unit.scenes[0].beats.find((b) => b.expect === 'P03')!;
  beat.freeReply = false;
  assert.equal(buildScene(unit, unit.scenes[0].id, ana).find((b) => b.phrase?.id === 'P03')!.freeReply, false);
});

test('scene: most of the spoken turns are questions, so smart replies reach most of the game', () => {
  let spoken = 0;
  let free = 0;
  for (const u of units) for (const s of u.scenes) for (const b of buildScene(u, s.id, ana)) if (b.target) (spoken++, b.freeReply && free++);
  assert.ok(free / spoken > 0.5, `${free} of ${spoken}`);
});
