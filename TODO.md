# Elsewhere — open tasks

From the project review on 2026-11-19. Already fixed: album store path (data now in `apps/api/data/albums.json`) and `.env*` gitignore.

## P1 — Bugs (all fixed 2026-11-19)

- [x] **Keep previous screenplay cuts.** Albums now have `previousScreenplays`, which holds the 20 most recent earlier cuts. The screenplay view has a cut picker.
- [x] **Demo-mode screenplay drops memories.** The fallback groups memories into at most 8 scenes instead of slicing to 4.
- [x] **One failed save breaks every later save.** The write queue recovers after a failed flush; the caller still gets the error.
- [x] **Error banner sticks around.** Errors now clear when you switch albums or start a new action, and the banner has a dismiss button.
- [x] **Dismissing a note drops the `directing` status.** Dismissing no longer changes the album status.

## P2 — Built but not shown in the UI (all done 2026-11-19)

- [x] The director's analysis shows as a collapsible "Director's reading" panel on the timeline. It notes when the timeline has changed since the analysis was made.
- [x] The screenplay header shows the series promise and director intention. Each scene has collapsible scene notes: emotional turn, visual motif, source memories, grounded details, and illustration brief.
- [x] The memory form has an "Optional details for the director" section: still frame, protected facts, emotional beat, intensity, and turning point.
- [x] An optional director intention field on the timeline is used for the next build. If it's left empty, the default intention is used.

## P2 — Missing features

- [ ] Delete a memory (with confirmation; bumps the revision).
- [x] Delete an album (sidebar trash icon, confirm dialog, `DELETE /v1/albums/:albumId`). Uploaded photo files are not removed yet.
- [ ] Export an album (JSON) and a screenplay (text or Fountain/PDF).
- [ ] Modals: close on Escape, trap focus, and return focus when closed (`StudioModal`).
- [ ] Run generation as a background job. Director and screenplay requests currently block for about 2–3 min on local Ollama with no progress or cancel. Add a job with status polling or streaming, and a cancel button.

## P3 — Quality (done 2026-11-19)

- [x] Web tests with Vitest, jsdom, and Testing Library (`pnpm --filter @elsewhere/web test`, and part of the root `pnpm test`). Covers the service layer (6 tests) and the main flow: add memory → reorder → intention → generate, plus showing and dismissing an error.
- [x] API tests for the AI path with a mocked local provider: strict schema request, fenced JSON, repair retry, invalid output twice (502), `json_object` fallback, unreachable server, model readiness. Screenplay grounding: a scene with no real memory is rejected without saving, unknown IDs are dropped, and model-written details are replaced with stored evidence.
- [x] Minor and patch dependency updates: Next 16.4.6, React 19.3.1, Fastify 5.12, Zod 4.6, TanStack Query 5.108, and others.
- [x] Split `narrative-studio/index.tsx` (906 lines) into `containers/narrative-studio/components/*`. The container is now 250 lines.
- [x] Found while adding tests: the service functions threw synchronously on invalid input. They are now `async`, so they always reject.

## P3 — Major dependency upgrades (done 2026-11-19, except where blocked)

- [x] `vitest` 4 → 5, `openai` 6 → 7, `@openai/agents` 0.4 → 0.22, `@fastify/rate-limit` 10 → 11, `dotenv` 17 → 18, `concurrently` 9 → 10, `lucide-react` 0.x → 1.x. Checked with a live Ollama screenplay generation.
- [x] `typescript` 5.9 → 6.0.
- [x] `eslint` / `@eslint/js` 9 → 10 in the API.
- [ ] **Blocked:** `typescript` 6.0 → 7. typescript-eslint supports TypeScript only below 6.1. Retry when it supports TypeScript 7.
- [ ] **Blocked:** `eslint` 9 → 10 in the web app. `eslint-config-next` 16.4 depends on eslint-plugin-react, eslint-plugin-import and eslint-plugin-jsx-a11y, which support only ESLint 9. Retry with a later Next release.
- [ ] Keep `@types/node` on 24 to match the Node 24 runtime.

## P3 — Later (Milestone 3 in ARCHITECTURE.md)

- [ ] Accounts and ownership checks.
- [ ] Move storage from JSON to Postgres. `docker-compose.yml` already defines Postgres and Redis, but nothing uses them.
- [x] Optimistic revision conflicts (done 2026-11-19). Every change sends `If-Match: "<revision>"`. A stale view gets a 409, sees a message, and the album reloads automatically. Saves are compare-and-set on `updatedAt`. Director and screenplay generation apply their results to the latest album, so edits made while the model is working are kept, and the new cut is shown as stale if the timeline changed.

## Director and notebook (2026-12-12, branch `feat/memory-notebook`)

- [x] Director rewritten around sense memory: one short question at a time, private subtext, about five questions then the notebook.
- [x] Memory notebook with remembered / hazy / imagined lines checked in code, elicited flags, quotes only when given.
- [x] Not quite, Remove and That's true; tap a name to fix or remove it. Removed lines never return in any telling.
- [x] Second-person story with on-device read-aloud; stale when the notebook changes.
- [x] Screenplay told from notebooks: beat outline, then dialogue per scene; a scene must give everyone named on its memories a line.
- [x] Hazy-memory UI: warm and dusk palettes, grain, light leaks, blur-in, dissolve, reduced-motion support.
- [x] First run on `gemma4:12b` (2026-12-12). Director questions take 5–15 s, a notebook ~25–45 s, a story ~20–55 s (a short first draft gets one longer retry), and a two-memory screenplay ~3.5 min. Fixed from that run: repeated director approaches (now rejected and retried), word endings in the evidence check ("gives"/"giving"), quotes not attributed, thin stories, duplicate screenplay scenes, packed action blocks, "(hazy)" labels and repeated lines in scenes, and backed action lines labelled imagined.
- [ ] Still seen on `gemma4:12b`: sluglines can misspell supplied places ("HERZLZ STREET"); stories sometimes turn a hazy detail into "you imagine…"; the model labels some plain answers `hazy` (code only downgrades, never upgrades, notebook lines).
- [ ] Run more real memories through it, ideally other people's, and judge the notebook and story.
- [ ] Mark the screenplay view's stale banner with *which* notebook changed.
- [ ] More tellings: a printable page and an audio file of the story.
- [ ] The album-wide "Questions" view and the per-memory session overlap; decide whether to keep both.

## Screenplay quality (open)

- [ ] Try a larger local model (`gemma4:26b`, 16 GB) and compare against the 12B model (a later phase).
- [ ] Raise the per-scene dialogue floor (currently 3) once the model handles it.
- [x] Require everyone listed in a memory's notebook to speak in that memory's scene (2026-12-12).
- [ ] Add a Claude (Anthropic API) provider (a later phase). Needs an Anthropic API key, which is separate from a Claude subscription.
- [ ] Delete a memory is still open; so is removing photo files when an album is deleted.

## Housekeeping

- [x] `git init`, first commit, pushed to the private repo https://github.com/itamarbrafman/elsewhere (2026-11-19).
- [ ] Delete `.env.save`. It's an old storyworld-era config that contains an OpenAI key, and the app doesn't use it.
- [ ] Delete `apps/api/data/worlds.json` (148 KB of storyworld-era data, unused) and `apps/api/data/albums.seed-backup.json` once you're happy with the migrated data.
- [ ] Remove the empty `work/` folder, and the empty leftover `~/Documents/Codex/2026-07-11/can/elsewhere-storyworld/`.

## Product direction (see docs/product-direction.md)

- [x] #2 Remembered / imagined lines with keep, rewrite, correct (2026-11-19).
- [x] #3 Remembering session as the default view (2026-11-19).
- [x] #4 Easier input: one-line memories, dictation, quick capture, local photos (2026-11-19).
- [ ] #1 Run 5–10 real sets of memories through it and judge the output.
- [ ] #5 Shareable end product (PDF / storyboard / audio).
- [ ] #6 Pick one audience.
- [ ] #7 Decide the privacy position. Note: dictation uses the browser's speech service, which in Chrome sends audio to Google.
- [ ] Screenplays saved before line labels existed show every line as "imagined" until rebuilt.
