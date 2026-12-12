# Elsewhere

Elsewhere is a calm memory-to-screenplay tool. People collect memories inside albums, arrange them on a chronological timeline, and generate a screenplay directly from that order. It is not a journal and it is not a chatbot.

Each album is a living chapter. Adding, editing, or reordering a memory creates a new timeline cut. The latest screenplay is marked stale until rebuilt from the current timeline, and earlier cuts stay available from the cut picker in the screenplay view.

## What is implemented

- **Remembering session** (the default view): the director asks a few questions at a time, one shown at a time; answers can be dictated, skipped, or added to the timeline as their own memory. When a round runs out, the next one is requested automatically.
- **Remembered vs imagined:** every screenplay line is labelled; a "remembered" label the model can't back with your words is downgraded in code. Click any line to keep it, rewrite it, or correct it with what really happened (corrections become source material).
- **Easy input:** one-line memories, dictation (browser speech recognition; in Chrome audio goes to Google), quick capture that splits a long account into memories in your own words, and photos stored locally (models never see them).
- Album library with a seeded cinematic demo album. Albums can be deleted from the sidebar (trash icon, with a confirm step); deleting is permanent.
- Guided memory capture covering what happened, sensory details, emotions in the moment, an optional photo reference, and optional date/place/people.
- Drag-and-drop chronological timeline plus accessible move-earlier/move-later controls.
- Revisioned source state: additions, edits, director answers, and reordering all increment the album cut.
- One ordered timeline as the only screenplay source of truth.
- Evidence-grounded screenplay generation that uses the ordered memories without replacing supplied facts. Every scene must include spoken dialogue (at least three lines, enforced by the output schema); the person remembering speaks as `ME`, and people named in the memories can speak too.
- Staleness rules that preserve previous screenplay cuts while making it clear when the underlying album has changed.
- Provider-neutral structured AI: OpenAI, Ollama, LM Studio, or deterministic demo mode.
- Zero-setup local JSON persistence with atomic writes and shared Zod validation.
- Fastify API tests covering album creation, memory order, directing, director answers, and screenplay generation.

## Run locally

Requirements: Node.js 22 or newer and pnpm.

```bash
cd /path/to/elsewhere-storyworld
pnpm install
pnpm dev
```

Open `http://localhost:3000`. The API runs at `http://localhost:4000`. If port 3000 is taken, run the two apps yourself on other ports, for example the API with `PORT=4100 WEB_ORIGIN=http://localhost:3100 pnpm --filter @elsewhere/api dev` and the web app with `NEXT_PUBLIC_API_URL=http://localhost:4100 pnpm --filter @elsewhere/web exec next dev -p 3100`.

The included `.env` selects Ollama. Start Ollama before using AI generation:

```bash
ollama pull gemma4:12b
ollama create elsewhere-gemma4:12b -f ollama/Modelfile
ollama list
pnpm dev
```

The timeline and saved albums work immediately. Director and screenplay generation can take several minutes on a local model. To use a different Ollama model, change the `FROM` line in `ollama/Modelfile`, recreate it, and update `LOCAL_AI_MODEL`.

To use the seeded no-model experience, set `AI_PROVIDER=demo`. To use OpenAI, set `AI_PROVIDER=openai` and add `OPENAI_API_KEY`.

Check provider health:

```bash
curl http://localhost:4000/health
curl http://localhost:4000/v1/ai/status
```

## Known limits

- Output quality depends heavily on the model. The default 12B local model follows the dialogue rule but writes thin dialogue, often only the narrator speaking to themself, and sometimes leaves out a person named on a memory. A larger model (for example `gemma4:26b` in `ollama/Modelfile`) or a hosted provider should do better.
- The app has no Anthropic/Claude provider. Supported providers are OpenAI, Ollama, LM Studio, and demo mode.
- Dictation uses the browser's speech recognition. The web app's `Permissions-Policy` header in `apps/web/next.config.ts` must allow `microphone=(self)` or Chrome refuses the mic.
- Deleting an album does not remove its uploaded photo files from disk.

## Main code surfaces

```text
apps/web/src/
  containers/narrative-studio/  Album, guided memory, timeline, screenplay UI
  hooks/                        React Query server-state workflows
  services/                     Validated HTTP boundary

apps/api/src/
  agents/                       Director schemas, prompts, structured runner
  repositories/                 File and in-memory album persistence
  routes/                       Album HTTP API
  services/                     Album revision, direction, screenplay use cases

packages/contracts/             Shared Zod domain and seeded demo album
```

## Quality commands

```bash
pnpm typecheck
pnpm test
pnpm lint
pnpm build
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for state rules, agent boundaries, and recommended next milestones.
