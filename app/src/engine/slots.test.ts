/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getUnit } from '../content';
import { buildScene } from './scene';
import { heardInstead } from './slots';

const ana = { id: 'c1', name: 'Ana', age: 8 as const, ageWord: 'oito', sibling: 'Tomás', avatar: '🦊' };
const beats = buildScene(getUnit('unit-01'), getUnit('unit-01').scenes[0].id, ana);
const nameBeat = beats.find((b) => b.phrase?.id === 'P03')!;
const ageBeat = beats.find((b) => b.phrase?.id === 'P05')!;

test('slots: their own name in the phrase counts, and Gui says it back', () => {
  const r = heardInstead('Chamo-me João.', nameBeat.templates!, ana, 8);
  assert.deepEqual(r, { slot: 'name', value: 'João', recast: 'Chamas-te João? Que nome bonito!' });
});

test('slots: a two-word name, and a name the recogniser wrote in lower case', () => {
  assert.equal(heardInstead('chamo-me maria joão', nameBeat.templates!, ana, 8)?.value, 'Maria João');
  assert.equal(heardInstead('o meu nome é Pedro', nameBeat.templates!, ana, 8)?.value, 'Pedro');
});

test('slots: a different age counts, and Gui says that age back', () => {
  assert.deepEqual(heardInstead('Tenho dez anos.', ageBeat.templates!, ana, 8), { slot: 'age', value: 'dez', recast: 'Tens dez anos? Já és grande!' });
  assert.equal(heardInstead('tenho 3 anos', ageBeat.templates!, ana, 8)?.recast, 'Tens três anos? Já és grande!');
});

test('slots: a lone word, or the phrase without a name, is not taken as a name', () => {
  assert.equal(heardInstead('olá', nameBeat.templates!, ana, 8), null);
  assert.equal(heardInstead('chamo-me', nameBeat.templates!, ana, 8), null);
  assert.equal(heardInstead('banana', nameBeat.templates!, ana, 8), null);
});

test('slots: the profile name or age is left to the normal match', () => {
  assert.equal(heardInstead('Chamo-me Ana', nameBeat.templates!, ana, 8), null);
  assert.equal(heardInstead('tenho oito anos', ageBeat.templates!, ana, 8), null);
});

test('slots: no number, no age', () => {
  assert.equal(heardInstead('tenho muitos anos', ageBeat.templates!, ana, 8), null);
});
