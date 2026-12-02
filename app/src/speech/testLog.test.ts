/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endTestSession, logEntry, logUrl, parseSwitch, sessionName, startTestSession, testSessionAudio } from './testLog';

process.env.EXPO_PUBLIC_SPEECH_PROXY_URL = 'https://proxy.example/recognize';
process.env.EXPO_PUBLIC_SPEECH_PROXY_KEY = 'app';

function recorder(status = 200) {
  const sent: { url: string; key: string | null; body: { session: string; n: number; entry: Record<string, unknown>; audio?: string } }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    sent.push({ url, key: new Headers(init.headers).get('X-App-Key'), body: JSON.parse(String(init.body)) });
    return new Response('{}', { status });
  }) as unknown as typeof fetch;
  return { sent, fetchFn };
}

test('test log: session names say who and when, and sort by time', () => {
  assert.equal(sessionName('Tomás', new Date(2026, 11, 2, 9, 5)), 'tomas-20261202-0905');
  assert.equal(sessionName('', new Date(2026, 0, 1, 0, 0)), 'child-20260101-0000');
  assert.equal(logUrl('https://x.workers.dev/recognize'), 'https://x.workers.dev/log');
});

test('test log: entries go to the proxy in order, with audio only when ticked', async () => {
  const { sent, fetchFn } = recorder();
  const id = startTestSession({ childName: 'Ana', audio: false, meta: { age: 8 }, fetchFn, now: new Date(2026, 11, 2, 10, 15) });
  assert.equal(id, 'ana-20261202-1015');
  assert.equal(testSessionAudio(), false);
  logEntry({ kind: 'turn', heard: 'ola' }, new Uint8Array([1, 2, 3]));
  const summary = await endTestSession('back to start');
  assert.deepEqual(sent.map((s) => [s.body.n, s.body.entry.kind]), [[0, 'start'], [1, 'turn'], [2, 'end']]);
  assert.equal(sent[0].url, 'https://proxy.example/log');
  assert.equal(sent[0].key, 'app');
  assert.equal(sent[1].body.audio, undefined, 'no audio unless ticked');
  assert.equal(summary?.sent, 3);
  // Nothing more once it has ended.
  logEntry({ kind: 'turn' });
  assert.equal(sent.length, 3);
});

test('test log: audio goes with the turn when ticked', async () => {
  const { sent, fetchFn } = recorder();
  startTestSession({ childName: 'Ana', audio: true, meta: {}, fetchFn });
  assert.equal(testSessionAudio(), true);
  logEntry({ kind: 'turn' }, new Uint8Array([82, 73, 70, 70]));
  await endTestSession('done');
  assert.equal(sent[1].body.audio, 'UklGRg==');
});

test('test log: a proxy without logs set up stops the session sending, and says why', async () => {
  const { sent, fetchFn } = recorder(501);
  startTestSession({ childName: 'Ana', audio: false, meta: {}, fetchFn });
  await new Promise((t) => setTimeout(t, 5));
  logEntry({ kind: 'turn' });
  const summary = await endTestSession('done');
  assert.equal(sent.length, 1);
  assert.match(summary?.error ?? '', /not set up/);
});

test('test log: the switch reads safely', () => {
  assert.deepEqual(parseSwitch(null), { armed: false, audio: false });
  assert.deepEqual(parseSwitch('{"armed":true,"audio":true}'), { armed: true, audio: true });
  assert.deepEqual(parseSwitch('oops'), { armed: false, audio: false });
});
