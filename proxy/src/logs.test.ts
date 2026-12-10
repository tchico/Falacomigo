import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, type Env } from './handler';
import { DAILY_LOG_LIMIT, LOG_TTL_S, type LogStore } from './logs';

function store(): LogStore & { m: Map<string, { v: string; ttl?: number }> } {
  const m = new Map<string, { v: string; ttl?: number }>();
  return {
    m,
    get: async (k) => m.get(k)?.v ?? null,
    put: async (k, v, o) => void m.set(k, { v, ttl: o?.expirationTtl }),
    delete: async (k) => void m.delete(k),
    // Two keys a page, to exercise the cursor.
    list: async ({ prefix, cursor }) => {
      const all = [...m.keys()].filter((k) => k.startsWith(prefix)).sort();
      const from = cursor ? Number(cursor) : 0;
      const page = all.slice(from, from + 2);
      const done = from + 2 >= all.length;
      return { keys: page.map((name) => ({ name })), list_complete: done, cursor: done ? undefined : String(from + 2) };
    },
  };
}

const env = (logs = store()): Env => ({ AZURE_SPEECH_KEY: 'a', AZURE_SPEECH_REGION: 'westeurope', APP_KEY: 'app', LOG_KEY: 'log', LOGS: logs });
const deps = { fetch: (async () => new Response('{}')) as unknown as typeof fetch, now: () => new Date('2026-12-02T10:00:00Z') };
const write = (body: unknown, key = 'app') =>
  new Request('https://proxy.example/log', { method: 'POST', headers: { 'X-App-Key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const read = (path: string, key = 'log', method = 'GET') => new Request(`https://proxy.example${path}`, { method, headers: { 'X-Log-Key': key } });
const wav = Buffer.from('RIFF....WAVEfmt data').toString('base64');

test('logs: the app writes turns, with audio, kept for 14 days', async () => {
  const e = env();
  assert.equal((await handle(write({ session: 'ana-20261202-1000', n: 0, entry: { kind: 'start' } }), e, deps)).status, 200);
  assert.equal((await handle(write({ session: 'ana-20261202-1000', n: 1, entry: { kind: 'turn', heard: 'ola' }, audio: wav }), e, deps)).status, 200);
  const logs = e.LOGS as ReturnType<typeof store>;
  assert.equal(logs.m.get('s:ana-20261202-1000:0001')?.ttl, LOG_TTL_S);
  assert.equal(logs.m.get('a:ana-20261202-1000:0001')?.ttl, LOG_TTL_S);
});

test('logs: only the log key reads them back: sessions, entries, then audio', async () => {
  const e = env();
  for (let n = 0; n < 3; n++) await handle(write({ session: 's1', n, entry: { kind: 'turn', n }, ...(n === 2 ? { audio: wav } : {}) }), e, deps);
  await handle(write({ session: 's2', n: 0, entry: { kind: 'start' } }), e, deps);

  assert.equal((await handle(read('/logs', 'app'), e, deps)).status, 401, 'the app key cannot read');
  assert.deepEqual(await (await handle(read('/logs'), e, deps)).json(), {
    sessions: [
      { session: 's2', entries: 1, audio: 0 },
      { session: 's1', entries: 3, audio: 1 },
    ],
  });
  const s1 = (await (await handle(read('/logs/s1'), e, deps)).json()) as { entries: { n: number; audio: boolean }[] };
  assert.deepEqual(s1.entries.map((x) => [x.n, x.audio]), [[0, false], [1, false], [2, true]]);
  const clip = await handle(read('/logs/s1/2.wav'), e, deps);
  assert.equal(clip.headers.get('Content-Type'), 'audio/wav');
  assert.equal(Buffer.from(await clip.arrayBuffer()).toString(), 'RIFF....WAVEfmt data');
  assert.equal((await handle(read('/logs/s1/1.wav'), e, deps)).status, 404);
});

test('logs: a session can be deleted straight away', async () => {
  const e = env();
  await handle(write({ session: 's1', n: 0, entry: { kind: 'turn' }, audio: wav }), e, deps);
  assert.deepEqual(await (await handle(read('/logs/s1', 'log', 'DELETE'), e, deps)).json(), { deleted: 2 });
  assert.deepEqual(await (await handle(read('/logs'), e, deps)).json(), { sessions: [] });
});

test('logs: bad writes are refused, and so is anything once the day\'s cap is reached', async () => {
  const e = env();
  assert.equal((await handle(write({ session: 'x', n: 0, entry: { a: 1 } }, 'nope'), e, deps)).status, 401);
  assert.equal((await handle(write({ session: '../x', n: 0, entry: { a: 1 } }), e, deps)).status, 400);
  assert.equal((await handle(write({ session: 'x', n: -1, entry: { a: 1 } }), e, deps)).status, 400);
  assert.equal((await handle(write({ session: 'x', n: 0, entry: { big: 'a'.repeat(30_000) } }), e, deps)).status, 413);
  assert.equal((await handle(write({ session: 'x', n: 0, entry: { a: 1 }, audio: 'a'.repeat(400_000) }), e, deps)).status, 413);
  await (e.LOGS as ReturnType<typeof store>).put('count:2026-12-02', String(DAILY_LOG_LIMIT));
  assert.equal((await handle(write({ session: 'x', n: 0, entry: { a: 1 } }), e, deps)).status, 429);
});

test('logs: without the KV namespace or key, logging is simply off', async () => {
  const off: Env = { AZURE_SPEECH_KEY: 'a', AZURE_SPEECH_REGION: 'westeurope', APP_KEY: 'app' };
  assert.equal((await handle(write({ session: 'x', n: 0, entry: { a: 1 } }), off, deps)).status, 501);
  assert.equal((await handle(read('/logs'), off, deps)).status, 501);
});
