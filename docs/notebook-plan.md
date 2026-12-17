# Plan: the director and the memory notebook

Written 2026-12-12. Status: built on `feat/memory-notebook` (2026-12-12), with the five decisions approved as written. No model or provider changes: `gemma4:12b` stays the default and `demo` must run the whole flow.

## The new path

Share one memory → the director asks one question at a time (5–8 by default) → see the notebook → hear the story. Albums, the timeline and the screenplay stay available behind a menu.

## Data model (`packages/contracts` first)

Everything stays on the album so revisions, `If-Match` and the atomic JSON store keep working unchanged.

- `album.notebooks: MemoryNotebook[]`, at most one per memory.
- `MemoryNotebook`: `memoryId`, `revision` (own counter, starts at 1), `title`, `people: string[]`, `moments: NotebookMoment[]`, `removedLines: { text, removedAt }[]`, `story: NotebookStory | null`, `createdAt`, `updatedAt`.
- `NotebookMoment`: `id`, `lines: NotebookLine[]` (a moment is one short stage-direction paragraph).
- `NotebookLine`: `id`, `text`, `certainty: 'remembered' | 'hazy' | 'imagined'`, `elicited: boolean` (came back only because the director asked), `review: null | 'confirmed' | 'corrected'`, `spoken: { speaker, words } | null` (quoted words, only if the user gave them).
- `NotebookStory`: `notebookRevision`, `title`, `paragraphs: string[]`, `createdAt`. It's stale when `notebook.revision > story.notebookRevision`, the same rule screenplays use.
- Director answers stay as `DirectorNote`s, so they remain source material for everything. A note gains `memoryId` (the memory whose session it belongs to) and `elicited: true`.
- **Private subtext:** `album.directorPrivate: { memoryId, subtext, updatedAt }[]`. API responses use a public album schema that omits it, so it never reaches the browser. It's only fed back to the director, notebook and story agents.

Old albums parse unchanged: every new field has a default.

## Part 1: The director

- Rewrite `DIRECTOR_MASTER_PROMPT.md` and `agents/director-master-prompt.ts` around sense memory. Keep one short concrete question at a time and favour the senses, the people and the edges of the frame. Never assume a detail the user hasn't given. Never state what the memory "is about".
- New per-memory agent `memoryDirectorAgent`, output `{ subtext, question, approach, lingerOn }`. The subtext is a private working guess, updated after every answer.
- New `POST /v1/albums/:albumId/memories/:memoryId/director/next` returns the album with one new open question for that memory. After 5 answered questions the response includes `offerNotebook: true`. The UI offers the notebook and the user can keep going (hard cap 8 per round, then the offer stays).
- Code guard: a question that mentions a capitalised name, place or number not found in the memory's evidence is rejected, and the runner retries once. In demo mode the question comes from a canned bank: light, smell, temperature, sound, hands, who was there, what they wore, what they said, just before, just after, just outside.
- The existing album-level `/direct` and the analysis panel stay for the timeline view only.

## Part 2: The notebook

- `services/notebook-service.ts` and an agent that builds the notebook from the memory, its answered notes, the private subtext and `removedLines`.
- `services/provenance.ts`, extended:
  - `remembered` not backed by the user's words → `imagined` (existing logic).
  - `remembered` backed only by a hedged sentence ("maybe", "I think", "not sure", "probably", "or was it") → `hazy`.
  - `hazy` with no backing → `imagined`.
  - `spoken.words` not found verbatim in the user's text → the quote is dropped.
  - Any line that matches a removed line → dropped. This also applies to the story and screenplay.
  - `elicited` is set in code: the line is backed by an answer but not by the original memory text.
- Routes (all send `If-Match`, all go through `services/album-service.ts` on the web):
  - `POST …/memories/:memoryId/notebook` builds or rebuilds the notebook.
  - `POST …/notebook/lines/:lineId/not-quite` opens one inline director question for that line.
  - `POST …/notebook/lines/:lineId/not-quite/answer` replaces the line with the answer (`remembered`, `corrected`) and stores the answer as a note. Album revision +1, notebook revision +1.
  - `POST …/notebook/lines/:lineId/remove` moves the line to `removedLines`. Notebook revision +1.
  - `POST …/notebook/lines/:lineId/true` (imagined lines only) sets the line to `remembered`, `confirmed`, and records it as the user's words. Album revision +1, notebook revision +1.
  - `PATCH …/notebook/people` renames or removes a person (notebook revision +1; a rename also counts as a correction).
- On a rebuild, lines the user has already reviewed are kept as they are.

## Part 3: Outputs

- **Story (default):** `POST …/notebook/story` writes a second-person story of about 300 words (two minutes read aloud), built only from the notebook. Hazy lines stay hazy ("maybe it was raining"). Imagined texture adds no new names, places, jobs or events. The subtext is carried but never stated. A code check drops paragraphs that contain a removed line or a capitalised name that isn't in the notebook.
- **Screenplay (export):** fed from the notebooks in timeline order. A memory without a notebook gets one built first. It runs in two steps:
  1. A beat outline: `{ beats: [{ moment, people, notebookLineIds }] }`.
  2. One call per scene writes dialogue from its beats. The scene schema is built per call, so it rejects a scene in which anyone named on its memories has no dialogue line (`ME` is the narrator). The existing runner retries once with the errors.

  The screenplay records `notebookRevisions: Record<memoryId, number>` alongside `albumRevision` and is stale if either has moved on. The review UI stays as it is.

## Part 4: UI

- Default view becomes **Remember**: share one memory (type, dictate or photo), then one question at a time, then the notebook, then the story. It uses a default "Memories" album created on first use. The album list, timeline and screenplay move into a quiet menu.
- **Notebook page:** a large title; a slim strip of names (tap → fix / remove); the moments as script-like paragraphs; one button, *Tell me the story*.
  - Certainty is shown as clarity: remembered lines are crisp; hazy lines get `blur(0.6px)` and softer contrast; imagined lines are italic, about 65% opacity and drift slowly by 1–2px.
  - A reviewed line transitions to crisp.
  - Tapping a line shows *Not quite* and *Remove*, plus a small *That's true* on imagined lines. *Not quite* opens the director's question inline. *Remove* dissolves the line (blur, rise, fade, about 900ms) before it's taken out.
- **Story page:** paragraphs fade in from a slight blur. Read-aloud uses the browser's `speechSynthesis`, preferring local voices.
- **Feel:**
  - Warm off-white by day and dusk by night.
  - An SVG-noise film grain overlay at about 4% opacity, plus radial light leaks at the edges, in `globals.css`.
  - Easing is slow, with no snapping.
  - `prefers-reduced-motion` turns off drift, grain animation and dissolves (they become plain fades).
  - Blur never exceeds 0.8px, and hazy and imagined text keeps WCAG AA contrast.
- CSS and Tailwind only, no new dependencies.

## Steps (each leaves `pnpm typecheck`, `test`, `lint`, `build` green)

1. Contracts: notebook, line, story and private-subtext schemas, the public album schema, schema tests.
2. Provenance: hazy downgrade, quote check, removed-line filter, with tests.
3. Director: prompt rewrite, per-memory agent, `director/next` route, private subtext, elicited flag, demo question bank, tests.
4. Notebook: build service and route, Not quite, Remove, That's true, people. Tests for each, plus "removed lines never come back" across rebuild, story and screenplay.
5. Story: service, route, demo story, staleness, tests.
6. Screenplay from notebooks: beat outline, per-scene dialogue, people-coverage schema, mocked-provider tests.
7. Web service functions and hooks for the new routes, with service tests.
8. UI: Remember flow, notebook page, story page, hazy styling, reduced motion; update the container tests.
9. Docs: `README.md`, `ARCHITECTURE.md`, `docs/product-direction.md`, `TODO.md`.

## Decisions I'd like you to confirm

1. **Subtext never leaves the server.** I'd strip it from API responses rather than only hiding it in the UI.
2. ***Not quite* question:** a short template chosen by line type ("What was it really like?", "What did it smell like, really?"), so it's instant. The alternative is a model call, which on the local 12B model means a wait of tens of seconds per tap.
3. **Read-aloud:** browser `speechSynthesis` with local voices preferred. Chrome's non-local voices send the text to Google, the same issue as dictation.
4. **Default album:** a new memory goes into an automatic "Memories" album unless the user picks one from the menu. *Changed 2026-12-12:* the album is chosen, optionally, on the share page before Begin (an existing album or a new one they name); with no choice the memory joins the scattered "Memories" album. There is no album question after Begin.
5. **Uncommitted work:** the album-deletion and dictation changes from `feat/delete-album` (45 changed files) are uncommitted and came along onto `feat/memory-notebook`. Do you want them committed on `feat/delete-album` first, so this branch only holds the new work?
