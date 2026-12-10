// Gui's smart replies (FR-31, scaled down to replies inside scenes; proxy/README.md). When the child says something
// real that the script doesn't cover, the proxy asks a language model whether it's sensible Portuguese that answers
// the question, and for Gui's next line. Only the words are sent, never audio, and the child's name is swapped for
// {nome} first (NFR-05). Off unless Dad turns it on in the parent zone.

export interface SmartReplyRequest {
  /** What Gui just asked. */
  question: string;
  /** The phrase the child is practising. */
  expected: string;
  /** What the recogniser heard. */
  heard: string;
  age: 6 | 8;
}

export interface SmartReplies {
  /** Gui's reply, or null when it wasn't understood, the service is off or slow, or anything failed. */
  ask(request: SmartReplyRequest, childName: string): Promise<string | null>;
  /** How the last ask went, for test sessions: "replied", "not understood", "timeout", or an HTTP status. */
  last?: { outcome: string; ms: number };
}

/**
 * Give up after this long, and keep to the script. Test sessions showed the language model taking 1.4-1.5 seconds, so
 * 1.5 lost most replies; Gui shows he's thinking meanwhile, and a real reply is worth the wait (NFR-01, NFR-12).
 */
export const SMART_REPLY_TIMEOUT_MS = 2500;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The child's name never leaves the tablet: it's sent as {nome} and put back in the reply. */
export function withoutName(text: string, name: string): string {
  return name.trim() ? text.replace(new RegExp(`(?<!\\p{L})${escape(name.trim())}(?!\\p{L})`, 'giu'), '{nome}') : text;
}
export const withName = (text: string, name: string) => text.replace(/\{nome\}/g, name);

export class ProxySmartReplies implements SmartReplies {
  constructor(
    private readonly url: string,
    private readonly appKey: string,
    private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init),
    private readonly timeoutMs = SMART_REPLY_TIMEOUT_MS,
  ) {}

  last?: { outcome: string; ms: number };

  async ask(request: SmartReplyRequest, childName: string): Promise<string | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const t0 = Date.now();
    const done = (outcome: string) => (this.last = { outcome, ms: Date.now() - t0 });
    try {
      const res = await this.fetchFn(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-App-Key': this.appKey },
        body: JSON.stringify({ ...request, heard: withoutName(request.heard, childName), question: withoutName(request.question, childName), expected: withoutName(request.expected, childName) }),
        signal: controller.signal,
      });
      if (!res.ok) {
        // The proxy passes on the language model's reason ("model not found"), for test sessions.
        const why = await res.json().then((b: { error?: unknown; detail?: unknown }) => [b.error, b.detail].filter((x) => typeof x === 'string').join(': ')).catch(() => '');
        done(`HTTP ${res.status}${why ? `: ${why}` : ''}`);
        return null;
      }
      const body = (await res.json()) as { understood?: unknown; reply?: unknown; why?: unknown; thinking?: unknown };
      const ok = body.understood === true && typeof body.reply === 'string' && body.reply;
      const note = (x: unknown) => (typeof x === 'string' && x ? ` (${x})` : '');
      const thinking = typeof body.thinking === 'string' ? `, thinking ${body.thinking}` : '';
      done(ok ? `replied${note(body.thinking)}` : `not understood${typeof body.why === 'string' ? ` (${body.why}${thinking})` : ''}`);
      return ok ? withName(body.reply as string, childName) : null;
    } catch (e) {
      done(controller.signal.aborted ? 'timeout' : `failed: ${String(e)}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** The proxy's /reply sits next to /recognize. */
export const replyUrl = (recognizeUrl: string) => recognizeUrl.replace(/\/recognize\/?$/, '') + '/reply';
