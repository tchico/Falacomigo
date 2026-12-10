# Notes for AI coding assistants

- The spec is `docs/design.md`. Requirements have IDs (FR-xx, NFR-xx) and matching GitHub issues. Work on one at a time and mention the ID in commits.
- Content (phrases, scenes, missions, guide text, Gui's shop in `content/shop.json`, the describe-and-guess cards in `content/guess.json`) lives in `content/` as JSON, never hard-coded in the app. `content/guide.json` and `tools/issues.json` are generated: edit `docs/parent-guide.md` or `docs/design.md`, then run `node tools/build-guide.mjs` and `node tools/build-issues.mjs`. `app/src/content/audioClips.ts` is generated too: after adding clips to `content/audio/<unit>/`, run `node tools/build-audio.mjs`. The journey map picture and the stops' x/y come from `tools/build-map.mjs`: after changing a stop's `lat`/`lon` in `content/journey.json`, run it (its header says how). Gui's background tune, `app/assets/music/gui-theme.mp3`, comes from `tools/build-music.mjs`.
- All Portuguese is **European Portuguese** (pt-PT): pequeno-almoço, autocarro, "tu" forms. Never Brazilian forms.
- Accepted answers in content packs are written normalised: lower case, no accents or punctuation (`app/src/engine/normalize.ts`). The content tests enforce this.
- Never write "Hmm" or "Hum" in a line: text-to-speech makes them sound wrong, and a content test fails on them. Sound effects like "Brrr…" are skipped by the voice automatically (`app/src/audio/spoken.ts`). When a line still won't read aloud well, give it a `spoken` version in the content pack.
- Speech check reports from the parent zone go in `content/speech-checks/` (see its README). The tests judge them again, so a change to accepted answers can't make the game miss real children's answers (NFR-11).
- Keep the game generous: never tell a child they're wrong. Near misses get a recast, not a correction (design doc §3 and §5).
- No accounts, ads, tracking or in-app purchases. Children's audio is not stored by default (NFR-05).
- Test sessions: when Dad says he ran one, fetch it with `node tools/fetch-test-logs.mjs <session>` (needs `FALA_PROXY` and `FALA_LOG_KEY`; see proxy/README.md). It lands in git-ignored `test-logs/`: read `turns.md`, analyse the clips, never commit any of it.
- App-specific Expo guidance is in `app/AGENTS.md`. Before finishing: `cd app && npm run typecheck && npm test`.
