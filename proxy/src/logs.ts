// Test-session logs (design doc §5, NFR-05). Only when Dad switches on a test session in the parent zone, the app
// sends each turn here: what the child was asked for, what was heard, timings and microphone levels, and, if he
// ticked it, the turn's audio. They're kept in his own Cloudflare KV for 14 days, then deleted automatically, so
// Claude can fetch them (tools/fetch-test-logs.mjs) and look for ways to make the game hear children better.
// Writing needs the app key; reading or deleting needs LOG_KEY, which is never in the app.

import { json, sameKey, type Deps, type Env } from './handler';

export interface LogStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list(opts: { prefix: string; cursor?: string }): Promise<{ keys: { name: string }[]; list_complete: boolean; cursor?: string }>;
}

/** Logs delete themselves after this long. */
export const LOG_TTL_S = 14 * 24 * 3600;
/** One turn's record, without audio. */
const MAX_ENTRY = 20_000;
/** Six seconds of audio in base64, with room to spare (as for /recognize). */
const MAX_AUDIO = 300_000;
/** Writes a day, so a leaked app key can't fill the store. A test session is a few dozen turns. */
export const DAILY_LOG_LIMIT = 1000;
const SESSION = /^[A-Za-z0-9_-]{1,48}$/;

const pad = (n: number) => String(n).padStart(4, '0');

export async function writeLog(request: Request, env: Env, deps: Deps): Promise<Response> {
  const store = env.LOGS;
  if (!store) return json(501, { error: 'test logs not set up' });
  let body: { session?: unknown; n?: unknown; entry?: unknown; audio?: unknown };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'bad json' });
  }
  const { session, n, entry, audio } = body;
  if (typeof session !== 'string' || !SESSION.test(session)) return json(400, { error: 'bad session' });
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 9999) return json(400, { error: 'bad entry number' });
  const text = JSON.stringify(entry ?? null);
  if (!entry || typeof entry !== 'object' || text.length > MAX_ENTRY) return json(413, { error: 'entry missing or too long' });
  if (audio !== undefined && (typeof audio !== 'string' || audio.length > MAX_AUDIO)) return json(413, { error: 'audio too long' });

  const day = deps.now().toISOString().slice(0, 10);
  const used = Number((await store.get(`count:${day}`)) ?? 0);
  if (used >= DAILY_LOG_LIMIT) return json(429, { error: 'daily log limit reached' });
  await store.put(`count:${day}`, String(used + 1), { expirationTtl: 3 * 24 * 3600 });

  await store.put(`s:${session}:${pad(n)}`, text, { expirationTtl: LOG_TTL_S });
  if (typeof audio === 'string' && audio) await store.put(`a:${session}:${pad(n)}`, audio, { expirationTtl: LOG_TTL_S });
  return json(200, { ok: true });
}

async function allKeys(store: LogStore, prefix: string): Promise<string[]> {
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await store.list({ prefix, cursor });
    out.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

/**
 * GET /logs: the sessions there are. GET /logs/<session>: its entries in order, each with `audio: true` when there's
 * a clip. GET /logs/<session>/<n>.wav: that clip. DELETE /logs/<session>: deletes the session now.
 */
export async function readLogs(request: Request, env: Env, path: string): Promise<Response> {
  const store = env.LOGS;
  if (!store || !env.LOG_KEY) return json(501, { error: 'test logs not set up' });
  if (!sameKey(request.headers.get('X-Log-Key') ?? '', env.LOG_KEY)) return json(401, { error: 'unauthorised' });
  const [, , session, file] = path.split('/');

  if (!session) {
    if (request.method !== 'GET') return json(404, { error: 'not found' });
    const counts = new Map<string, { entries: number; audio: number }>();
    for (const [prefix, field] of [['s:', 'entries'], ['a:', 'audio']] as const) {
      for (const k of await allKeys(store, prefix)) {
        const id = k.split(':')[1];
        const c = counts.get(id) ?? { entries: 0, audio: 0 };
        c[field]++;
        counts.set(id, c);
      }
    }
    return json(200, { sessions: [...counts].map(([id, c]) => ({ session: id, ...c })).sort((a, b) => b.session.localeCompare(a.session)) });
  }
  if (!SESSION.test(session)) return json(400, { error: 'bad session' });

  if (request.method === 'DELETE' && !file) {
    const keys = [...(await allKeys(store, `s:${session}:`)), ...(await allKeys(store, `a:${session}:`))];
    await Promise.all(keys.map((k) => store.delete(k)));
    return json(200, { deleted: keys.length });
  }
  if (request.method !== 'GET') return json(404, { error: 'not found' });

  if (file) {
    const m = /^(\d{1,4})\.wav$/.exec(file);
    if (!m) return json(404, { error: 'not found' });
    const b64 = await store.get(`a:${session}:${pad(Number(m[1]))}`);
    if (!b64) return json(404, { error: 'no audio' });
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(bytes, { status: 200, headers: { 'Content-Type': 'audio/wav' } });
  }

  const audio = new Set((await allKeys(store, `a:${session}:`)).map((k) => k.split(':')[2]));
  const keys = (await allKeys(store, `s:${session}:`)).sort();
  const entries = await Promise.all(
    keys.map(async (k) => {
      const n = k.split(':')[2];
      const raw = await store.get(k);
      return { n: Number(n), audio: audio.has(n), ...(raw ? (JSON.parse(raw) as object) : {}) };
    }),
  );
  return json(200, { session, entries });
}
