import { test } from 'node:test';
import assert from 'node:assert/strict';
import { azureRequest, checkReply, handle, parseAzure, resetThinking, type Env } from './handler';

const wavB64 = Buffer.from('RIFF....WAVEfmt ').toString('base64');

function kv() {
  const m = new Map<string, string>();
  return { store: m, get: async (k: string) => m.get(k) ?? null, put: async (k: string, v: string) => void m.set(k, v) };
}

const env = (over: Partial<Env> = {}): Env => ({ AZURE_SPEECH_KEY: 'azure', AZURE_SPEECH_REGION: 'westeurope', APP_KEY: 'secret', ...over });

const post = (body: unknown, key = 'secret', path = '/recognize') =>
  new Request(`https://proxy.example${path}`, { method: 'POST', headers: { 'X-App-Key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const good = { locale: 'pt-PT', expected: 'Olá!', audio: wavB64 };

function azure(body: unknown, status = 200) {
  const calls: Request[] = [];
  const fetchFn = (async (req: Request) => {
    calls.push(req);
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { calls, deps: { fetch: fetchFn, now: () => new Date('2026-10-01T10:00:00Z') } };
}

const success = { RecognitionStatus: 'Success', DisplayText: 'Olá.', NBest: [{ Display: 'Olá, Gui.' }] };

test('proxy: forwards the audio to Azure pt-PT and returns the transcript', async () => {
  const { calls, deps } = azure(success);
  const res = await handle(post(good), env(), deps);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { transcript: 'Olá, Gui.' });
  const req = calls[0];
  assert.match(req.url, /^https:\/\/westeurope\.stt\.speech\.microsoft\.com\/.*language=pt-PT/);
  assert.equal(req.headers.get('Ocp-Apim-Subscription-Key'), 'azure');
  assert.match(req.headers.get('Content-Type')!, /samplerate=16000/);
  // No reference text: it made Azure hear the expected phrase instead of what the child said.
  assert.equal(req.headers.get('Pronunciation-Assessment'), null);
});

test('proxy: an English word for "Como se diz?" goes to Azure en-GB (FR-11)', async () => {
  const { calls, deps } = azure({ RecognitionStatus: 'Success', DisplayText: 'Dog.' });
  const res = await handle(post({ ...good, locale: 'en-GB', expected: '' }), env(), deps);
  assert.equal(res.status, 200);
  assert.equal(((await res.json()) as { transcript: string }).transcript, 'Dog.');
  assert.match(calls[0].url, /language=en-GB/);
  assert.equal(calls[0].headers.get('Pronunciation-Assessment'), null);
});

test('proxy: rejects a wrong app key, other paths and other languages', async () => {
  const { calls, deps } = azure(success);
  assert.equal((await handle(post(good, 'nope'), env(), deps)).status, 401);
  assert.equal((await handle(post(good, 'secret', '/other'), env(), deps)).status, 404);
  assert.equal((await handle(post({ ...good, locale: 'pt-BR' }), env(), deps)).status, 400);
  assert.equal((await handle(post({ ...good, audio: 'x'.repeat(400_000) }), env(), deps)).status, 413);
  assert.equal(calls.length, 0);
});

test('proxy: nothing recognised gives an empty transcript', () => {
  assert.deepEqual(parseAzure({ RecognitionStatus: 'NoMatch' }), { transcript: '' });
  assert.deepEqual(parseAzure({ RecognitionStatus: 'InitialSilenceTimeout' }), { transcript: '' });
});

test('proxy: a speech service error is a 502, so the app falls back', async () => {
  const { deps } = azure({ error: 'x' }, 500);
  assert.equal((await handle(post(good), env(), deps)).status, 502);
});

test('proxy: caps recognitions per day (NFR-06)', async () => {
  const usage = kv();
  const { calls, deps } = azure(success);
  const e = env({ USAGE: usage, DAILY_LIMIT: '2' });
  assert.equal((await handle(post(good), e, deps)).status, 200);
  assert.equal((await handle(post(good), e, deps)).status, 200);
  assert.equal((await handle(post(good), e, deps)).status, 429);
  assert.equal(calls.length, 2);
  assert.equal(usage.store.get('usage:2026-10-01'), '2');
});

test('proxy: the request to Azure is plain recognition in the chosen language', () => {
  const req = azureRequest(env(), new Uint8Array([1]), 'en-GB');
  assert.match(req.url, /language=en-GB/);
  assert.equal(req.headers.get('Pronunciation-Assessment'), null);
});

test('proxy: answers the browser preflight and allows cross-site calls, for the web build', async () => {
  const { deps } = azure(success);
  const pre = await handle(new Request('https://proxy.example/recognize', { method: 'OPTIONS' }), env(), deps);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), '*');
  assert.match(pre.headers.get('Access-Control-Allow-Headers')!, /X-App-Key/);
  const res = await handle(post(good), env(), deps);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});

// Gui's smart replies (/reply)

const ask = { question: 'Brrr… tenho frio! Como estás tu?', expected: 'Estou bem!', heard: 'Estou cansado', age: 8 };
const gemini = (out: unknown, finishReason = 'STOP') => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] }, finishReason }] });

test('reply: off unless a Gemini key is set, and the app key is still checked', async () => {
  const { calls, deps } = azure({});
  assert.equal((await handle(post(ask, 'secret', '/reply'), env(), deps)).status, 501);
  assert.equal((await handle(post(ask, 'nope', '/reply'), env({ GEMINI_API_KEY: 'g' }), deps)).status, 401);
  assert.equal(calls.length, 0);
});

test('reply: sends only the text to Gemini, with Gui\'s instructions and strict safety, and returns the checked reply', async () => {
  resetThinking();
  const { calls, deps } = azure(gemini({ understood: true, reply: 'Estás cansado? Eu também! Estou cansado.' }));
  const res = await handle(post(ask, 'secret', '/reply'), env({ GEMINI_API_KEY: 'g', GEMINI_MODEL: 'gemini-test' }), deps);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { understood: true, reply: 'Estás cansado? Eu também! Estou cansado.', thinking: 'off' });
  const req = calls[0];
  assert.match(req.url, /models\/gemini-test:generateContent$/);
  assert.equal(req.headers.get('x-goog-api-key'), 'g');
  const sent = await req.json();
  assert.match(sent.systemInstruction.parts[0].text, /European Portuguese/);
  assert.deepEqual(JSON.parse(sent.contents[0].parts[0].text), ask);
  assert.ok(sent.safetySettings.every((s: { threshold: string }) => s.threshold === 'BLOCK_LOW_AND_ABOVE'));
  // Thinking off, and no output limit: a model that ran over 120 tokens anyway had every reply cut off.
  assert.deepEqual(sent.generationConfig.thinkingConfig, { thinkingBudget: 0 });
  assert.equal(sent.generationConfig.maxOutputTokens, undefined);
});

test('reply: a model that refuses to switch thinking off gets the least thinking it takes, remembered', async () => {
  resetThinking();
  const sent: Record<string, unknown>[] = [];
  // Like a model that must think, and only knows thinking levels.
  const fetchFn = (async (req: Request) => {
    const body = (await req.json()) as { generationConfig: { thinkingConfig?: Record<string, unknown> } };
    sent.push(body.generationConfig);
    if (body.generationConfig.thinkingConfig?.thinkingBudget === 0) return new Response(JSON.stringify({ error: { message: 'Thinking budget is not supported' } }), { status: 400 });
    return new Response(JSON.stringify(gemini({ understood: true, reply: 'Que bom!' })), { status: 200 });
  }) as unknown as typeof fetch;
  const deps = { fetch: fetchFn, now: () => new Date('2026-12-09T10:00:00Z') };
  const e = env({ GEMINI_API_KEY: 'g' });
  assert.deepEqual(await (await handle(post(ask, 'secret', '/reply'), e, deps)).json(), { understood: true, reply: 'Que bom!', thinking: 'minimal' });
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1].thinkingConfig, { thinkingLevel: 'minimal' });
  assert.equal(sent[1].maxOutputTokens, undefined, 'no limit while thinking');
  // The next reply goes straight to what works.
  await handle(post(ask, 'secret', '/reply'), e, deps);
  assert.equal(sent.length, 3);
  resetThinking();
});

test('reply: a model that refuses every thinking setting gets the plain request', async () => {
  resetThinking();
  const sent: Record<string, unknown>[] = [];
  const fetchFn = (async (req: Request) => {
    const body = (await req.json()) as { generationConfig: Record<string, unknown> };
    sent.push(body.generationConfig);
    if (body.generationConfig.thinkingConfig) return new Response('{}', { status: 400 });
    return new Response(JSON.stringify(gemini({ understood: true, reply: 'Que bom!' })), { status: 200 });
  }) as unknown as typeof fetch;
  const res = await handle(post(ask, 'secret', '/reply'), env({ GEMINI_API_KEY: 'g' }), { fetch: fetchFn, now: () => new Date('2026-12-09T10:00:00Z') });
  assert.equal(((await res.json()) as { thinking: string }).thinking, 'default');
  assert.equal(sent.length, 4);
  assert.equal(sent[3].maxOutputTokens, undefined);
  resetThinking();
});

test('reply: when the model fails, Google\'s reason comes back for the test log', async () => {
  const fetchFn = (async () => new Response(JSON.stringify({ error: { code: 404, message: 'models/gemini-x is not found for API version v1beta' } }), { status: 404 })) as unknown as typeof fetch;
  const res = await handle(post(ask, 'secret', '/reply'), env({ GEMINI_API_KEY: 'g' }), { fetch: fetchFn, now: () => new Date('2026-12-09T10:00:00Z') });
  assert.equal(res.status, 502);
  const body = (await res.json()) as { error: string; detail: string };
  assert.equal(body.error, 'language model 404');
  assert.match(body.detail, /is not found/);
});

test('reply: rejects bad input before calling the model', async () => {
  const { calls, deps } = azure({});
  const e = env({ GEMINI_API_KEY: 'g' });
  assert.equal((await handle(post({ ...ask, heard: '' }, 'secret', '/reply'), e, deps)).status, 400);
  assert.equal((await handle(post({ ...ask, heard: 'x'.repeat(300) }, 'secret', '/reply'), e, deps)).status, 400);
  assert.equal((await handle(post({ ...ask, age: 30 }, 'secret', '/reply'), e, deps)).status, 400);
  assert.equal(calls.length, 0);
});

test('reply: anything odd from the model comes back as not understood, saying why', () => {
  const none = { understood: false, reply: '' };
  const why = (r: ReturnType<typeof checkReply>) => r.why;
  assert.equal(why(checkReply(gemini({ understood: true, reply: 'Olá' }, 'MAX_TOKENS'))), 'cut off (MAX_TOKENS)');
  assert.equal(why(checkReply(gemini({ understood: false, reply: '' }))), 'model said no');
  assert.match(why(checkReply(gemini({ understood: true, reply: 'E você, está bem?' }))) ?? '', /^not pt-PT/);
  const plain = (r: ReturnType<typeof checkReply>) => ({ understood: r.understood, reply: r.reply });
  assert.deepEqual(plain(checkReply(gemini({ understood: false, reply: '' }))), none);
  assert.deepEqual(plain(checkReply(gemini({ understood: true, reply: 'Olá' }, 'SAFETY'))), none);
  assert.deepEqual(plain(checkReply({ candidates: [] })), none);
  assert.deepEqual(plain(checkReply({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] })), none);
  // Too long, a link or emoji, or Brazilian Portuguese.
  assert.deepEqual(plain(checkReply(gemini({ understood: true, reply: 'muito '.repeat(20) }))), none);
  assert.deepEqual(plain(checkReply(gemini({ understood: true, reply: 'Vê em https://exemplo.pt' }))), none);
  assert.deepEqual(plain(checkReply(gemini({ understood: true, reply: 'Que bom! 😀' }))), none);
  assert.deepEqual(plain(checkReply(gemini({ understood: true, reply: 'E você, está bem?' }))), none);
  assert.deepEqual(checkReply(gemini({ understood: true, reply: 'Que bom, {nome}! Eu também.' })), { understood: true, reply: 'Que bom, {nome}! Eu também.' });
  assert.equal(checkReply(gemini({ understood: true, reply: 'Hmm… que bom! Hum, eu também.' })).reply, 'Que bom! Eu também.');
});

test('reply: has its own daily cap', async () => {
  const usage = kv();
  const { deps } = azure(gemini({ understood: true, reply: 'Que bom!' }));
  const e = env({ GEMINI_API_KEY: 'g', USAGE: usage });
  usage.store.set('reply:2026-10-01', '300');
  assert.equal((await handle(post(ask, 'secret', '/reply'), e, deps)).status, 429);
  assert.equal(usage.store.get('usage:2026-10-01'), undefined);
});
