// Test sessions: only when Dad switches one on in the parent zone, each turn of the next session is sent to his
// speech proxy (POST /log), with its audio if he ticked that. The proxy keeps them in his own Cloudflare KV for
// 14 days, then deletes them, so Claude can fetch them (tools/fetch-test-logs.mjs) and see where the game mishears
// children. Off by default, and off again when the session ends, so ordinary play keeps no audio (NFR-05).

import { toBase64 } from './pcm';

/** The parent zone's switch: armed for the next session, and whether to include audio. */
export const TEST_SESSION_KEY = 'test-session';
/** What happened to the last test session, for the parent zone (so Dad can tell Claude its name). */
export const LAST_TEST_SESSION_KEY = 'test-session:last';

export interface TestSessionSwitch {
  armed: boolean;
  audio: boolean;
}

export interface TestSessionSummary {
  session: string;
  sent: number;
  failed: number;
  /** Why nothing could be sent, e.g. the proxy hasn't got test logs set up. */
  error?: string;
  at: number;
}

export function parseSwitch(raw: string | null): TestSessionSwitch {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<TestSessionSwitch>) : {};
    return { armed: v.armed === true, audio: v.audio === true };
  } catch {
    return { armed: false, audio: false };
  }
}

export function parseSummary(raw: string | null): TestSessionSummary | null {
  try {
    const v = raw ? (JSON.parse(raw) as TestSessionSummary) : null;
    return v && typeof v.session === 'string' ? v : null;
  } catch {
    return null;
  }
}

export const logUrl = (recognizeUrl: string) => recognizeUrl.replace(/\/recognize\/?$/, '') + '/log';

interface Session {
  id: string;
  n: number;
  audio: boolean;
  url: string;
  appKey: string;
  sent: number;
  failed: number;
  error?: string;
  /** Sends go one after another, so entries arrive in order. */
  queue: Promise<void>;
  t0: number;
}

let current: Session | null = null;

/** A session name that sorts by time and says who: "ana-20261202-1015". */
export function sessionName(childName: string, now: Date): string {
  const slug =
    childName
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 16) || 'child';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${slug}-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
}

export function startTestSession(opts: { childName: string; audio: boolean; meta: Record<string, unknown>; fetchFn?: typeof fetch; now?: Date }): string | null {
  const url = process.env.EXPO_PUBLIC_SPEECH_PROXY_URL;
  if (!url) return null;
  const now = opts.now ?? new Date();
  current = {
    id: sessionName(opts.childName, now),
    n: 0,
    audio: opts.audio,
    url: logUrl(url),
    appKey: process.env.EXPO_PUBLIC_SPEECH_PROXY_KEY ?? '',
    sent: 0,
    failed: 0,
    queue: Promise.resolve(),
    t0: now.getTime(),
  };
  if (opts.fetchFn) send = opts.fetchFn;
  logEntry({ kind: 'start', at: now.toISOString(), ...opts.meta });
  return current.id;
}

/** Whether turns should keep their audio for the log. */
export const testSessionAudio = (): boolean => !!current?.audio;
export const inTestSession = (): boolean => !!current;

let send: typeof fetch = (input, init) => fetch(input, init);

/** Adds an entry to the session's log, if one is running. Never throws and never holds the game up. */
export function logEntry(entry: Record<string, unknown>, audio?: Uint8Array): void {
  const s = current;
  if (!s || s.error) return;
  const n = s.n++;
  const body = JSON.stringify({ session: s.id, n, entry: { ms: Date.now() - s.t0, ...entry }, ...(audio && s.audio ? { audio: toBase64(audio) } : {}) });
  s.queue = s.queue.then(async () => {
    try {
      const res = await send(s.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App-Key': s.appKey }, body });
      if (res.ok) s.sent++;
      else {
        s.failed++;
        // Not set up on the proxy: stop trying for this session.
        if (res.status === 501) s.error = 'Test logs are not set up on the speech proxy (proxy/README.md, step 6).';
      }
    } catch {
      s.failed++;
    }
  });
}

/** Ends the session: logs the end and waits for everything to be sent. Returns what happened, for the parent zone. */
export async function endTestSession(reason: string): Promise<TestSessionSummary | null> {
  const s = current;
  if (!s) return null;
  logEntry({ kind: 'end', reason });
  current = null;
  await s.queue;
  return { session: s.id, sent: s.sent, failed: s.failed, error: s.error, at: Date.now() };
}
