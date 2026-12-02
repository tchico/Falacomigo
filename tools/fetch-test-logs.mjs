#!/usr/bin/env node
// Downloads test sessions from the speech proxy's log (proxy/src/logs.ts) for Claude to look at.
//
//   FALA_PROXY=https://fala-comigo-speech.<account>.workers.dev FALA_LOG_KEY=<LOG_KEY> node tools/fetch-test-logs.mjs
//       lists the sessions there are
//   ... node tools/fetch-test-logs.mjs <session>            downloads one into test-logs/<session>/
//   ... node tools/fetch-test-logs.mjs <session> --delete   deletes it from the proxy straight away
//
// test-logs/ is git-ignored: these are children's words, and voices if audio was ticked. Never commit them.
// Each session gets log.json (every entry), turns.md (one line a turn, for reading) and NNNN.wav for each clip.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = (process.env.FALA_PROXY ?? '').replace(/\/(recognize|log|logs)?\/?$/, '');
const key = process.env.FALA_LOG_KEY ?? '';
if (!base) {
  console.error('Set FALA_PROXY to the speech proxy address (and FALA_LOG_KEY to its LOG_KEY).');
  process.exit(1);
}
const headers = { 'X-Log-Key': key };
const [session, flag] = process.argv.slice(2);

async function get(path) {
  const res = await fetch(base + path, { headers });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res;
}

const s = (ms) => (typeof ms === 'number' ? `${(ms / 1000).toFixed(2)}s` : '–');
const f = (x) => (typeof x === 'number' ? x.toFixed(4) : '–');

if (!session) {
  const { sessions } = await (await get('/logs')).json();
  if (!sessions.length) console.log('No test sessions on the proxy.');
  for (const x of sessions) console.log(`${x.session}  ${x.entries} entries, ${x.audio} clips`);
} else if (flag === '--delete') {
  const res = await fetch(`${base}/logs/${session}`, { method: 'DELETE', headers });
  console.log(res.status, await res.text());
} else {
  const { entries } = await (await get(`/logs/${session}`)).json();
  const dir = join('test-logs', session);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'log.json'), JSON.stringify(entries, null, 2));
  const lines = ['| n | beat | expected | heard | result | try | outcome | 1st sound | let go | ended | voiced | voice | room | peak |', '|' + ' --- |'.repeat(14)];
  for (const e of entries) {
    if (e.kind === 'turn') {
      const t = e.timing ?? {};
      const l = e.levels ?? {};
      lines.push(
        `| ${e.n} | ${e.beat} | ${e.expected} | ${e.heard || '(nothing)'} | ${e.result}${e.instead ? ` (${e.instead})` : ''}${e.learnedHelped ? ' (learned)' : ''} | ${e.attempt} | ${e.outcome} | ${s(t.firstSoundMs)} | ${s(t.releasedMs)} | ${s(t.endedMs)} | ${s(e.voicedMs)} | ${f(l.voice)} | ${f(l.noise)} | ${f(l.peak)} |`,
      );
    } else {
      const { n, kind, ms, audio, ...rest } = e;
      lines.push(`| ${n} | **${kind}** | ${JSON.stringify(rest).replace(/\|/g, '/')} |`);
    }
    if (e.audio) writeFileSync(join(dir, `${String(e.n).padStart(4, '0')}.wav`), Buffer.from(await (await get(`/logs/${session}/${e.n}.wav`)).arrayBuffer()));
  }
  writeFileSync(join(dir, 'turns.md'), lines.join('\n') + '\n');
  console.log(`Saved ${entries.length} entries${entries.some((e) => e.audio) ? ' and their clips' : ''} to ${dir}/`);
}
