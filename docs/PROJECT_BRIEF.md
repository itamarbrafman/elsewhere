# Elsewhere: project brief

A single document to paste or attach into a chat, so someone (or another Claude) can understand the project without reading the code. Current as of 2026-12-12. Longer detail lives in `README.md`, `ARCHITECTURE.md`, `docs/product-direction.md`, `DIRECTOR_MASTER_PROMPT.md` and `TODO.md`.

## What it is

Elsewhere turns a person's real memories into a screenplay. It is not a journal and not a chatbot.

1. The user makes an **album** (a name and a short theme, for example "a trip" and "the last summer before everything changed").
2. They add **memories**: what happened, sensory details, emotions, an optional photo, optional date, place and people. One line is enough to start. They can type, dictate, paste a long account that gets split into memories, or start from a photo.
3. An AI **director** asks one question at a time about the memories (what was just outside the frame, what happened before or after). Answers enrich a memory or become new ones. This is the main experience, called the Remembering session.
4. Memories sit on an ordered **timeline** the user can drag around. That order is the only source of truth for the story.
5. The app builds a **screenplay**: scenes with sluglines, action and dialogue.
6. The user **reviews every line.** Each line is labelled `remembered` (the user supplied it) or `imagined` (the AI added it). The user can keep, rewrite, or correct a line. A correction becomes new source material.

The core promise: nothing is invented without the user knowing. The tension is that a screenplay needs dialogue and action nobody remembers word for word, so imagined lines are allowed but always labelled and may never contradict the evidence.

## Tech stack

- Monorepo with pnpm workspaces (Node 22+).
- `apps/web`: Next.js 16, React 19, TanStack Query, Tailwind. Container: `containers/narrative-studio`. All HTTP goes through `services/album-service.ts`.
- `apps/api`: Fastify 5. Routes in `routes/album-routes.ts`, logic in `services/`, storage in `repositories/`, AI prompts and schemas in `agents/`.
- `packages/contracts`: shared Zod schemas and the seeded demo album. Define shapes here before using them on either side.
- Storage: one local JSON file, written atomically (`apps/api/data/albums.json`). Photos are stored locally and never sent to a model.
- AI providers (`AI_PROVIDER` in `.env`): `ollama` (default, local), `lmstudio`, `openai`, or `demo` (no model, canned output). There is no Claude/Anthropic provider.

## How a request flows

Web UI, then a typed service with Zod validation, then a Fastify route, then a service, then (for generation) a structured-output agent, then the repository. The browser never sees provider credentials.

## Key rules in the code

- An album has an integer `revision`. Adding, editing or reordering memories, answering director notes, and correcting lines all increment it. A screenplay records the revision it was built from and is shown as stale when the album moves on. Older screenplay cuts are kept.
- Every change sends `If-Match: "<revision>"`; a stale view gets a 409 and reloads.
- Screenplay lines have a `provenance` field. A `remembered` label the model cannot back with the user's own words is downgraded to `imagined` in code (`services/provenance.ts`).
- The screenplay prompt is in `apps/api/src/agents/story-agents.ts`; the director's principles are in `DIRECTOR_MASTER_PROMPT.md`. The output schema in `agents/narrative-schemas.ts` rejects any scene with fewer than three dialogue lines, and the local-model runner retries once with the validation errors.
- Dialogue speakers: the person remembering is `ME`; people named in the memories can speak under their names; unnamed people use a plain label drawn from the evidence. Invented lines may add no new names, places, jobs or events.

## Running it

```bash
pnpm install
pnpm dev        # web on :3000, API on :4000
```

For the default local model: `ollama pull gemma4:12b`, then `ollama create elsewhere-gemma4:12b -f ollama/Modelfile`. Set `AI_PROVIDER=demo` to run with no model. Quality checks: `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`.

## Recent work

- Album deletion: `DELETE /v1/albums/:albumId`, a trash icon on each sidebar album, a confirm dialog, and a "No albums yet" empty state. The API's CORS config had to allow `DELETE`.
- Dictation fix: a `Permissions-Policy` header in `apps/web/next.config.ts` had `microphone=()`, which blocked the mic for the app's own pages. It is now `microphone=(self)`.
- Screenplay prompt rewritten to require dialogue, plus the schema check above.

## Known problems and open questions

- **Dialogue is thin on the default 12B local model.** It now writes dialogue, but only about the minimum, mostly the narrator talking to themself, and it sometimes leaves out a person named on a memory.
- **Next steps being considered:** try `gemma4:26b` (16 GB download, fits a 24 GB Mac), raise the dialogue floor, require everyone listed on a memory to appear in its scene, and add an Anthropic provider (needs an Anthropic API key, separate from a Claude subscription).
- Deleting an album leaves its uploaded photos on disk. Deleting a single memory is not built.
- The product idea itself is unproven: no one has run many real sets of memories through it and judged the result. See `docs/product-direction.md`.
- Dictation in Chrome sends audio to Google. Privacy position is undecided.
- No accounts, no database (see Milestone 3 in `ARCHITECTURE.md`).

## Conventions

- Match existing style; no comments unless they explain a non-obvious reason.
- Read `DIRECTOR_MASTER_PROMPT.md` before changing prompts, capture or director behaviour.
- Never expose `OPENAI_API_KEY` or other keys to the web app.
