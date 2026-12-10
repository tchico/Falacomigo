/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { units } from '../content';
import { pictureFor, pictureNames, whereFor } from './pictures';

test('pictures: content image names become stand-in pictures', () => {
  assert.deepEqual(pictureFor('food:bread-soup-fish'), ['🍞', '🍲', '🐟']);
  assert.deepEqual(pictureFor('photo:dad'), ['👨']);
  assert.deepEqual(pictureFor('unknown:thing'), []);
  assert.deepEqual(pictureFor(undefined), []);
});

test('pictures: "where is it?" pictures say what is where, and every one in the content can be drawn', () => {
  assert.deepEqual(whereFor('where:map-under-chair'), { thing: 'map', where: 'under', place: 'chair' });
  assert.equal(whereFor('where:map-beside-chair'), null);
  assert.equal(whereFor('food:bread'), null);
  for (const u of units) for (const s of u.scenes) for (const b of s.beats) {
    if (!b.image) continue;
    assert.ok(b.image.startsWith('where:') ? whereFor(b.image) : pictureFor(b.image).length, `${s.id}/${b.id}: ${b.image}`);
  }
});

test('pictures: every picture name in the game has a drawing, not an emoji', async () => {
  // Read the drawing names from the source, so the test doesn't load react-native-svg.
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('./drawings/Drawing.tsx', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('const DRAWINGS'), src.indexOf('};', src.indexOf('const DRAWINGS')));
  const drawn = new Set([...block.matchAll(/(\w+):/g)].map((m) => m[1]));
  const used = new Set<string>();
  for (const u of units) for (const s of u.scenes) for (const b of s.beats) {
    const w = whereFor(b.image);
    for (const n of w ? [w.thing, w.place] : pictureNames(b.image)) used.add(n);
  }
  assert.deepEqual([...used].filter((n) => !drawn.has(n)), []);
});
