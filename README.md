# Elsewhere

Elsewhere is a calm memory-to-screenplay tool. People collect memories inside albums, arrange them on a chronological timeline, and generate a screenplay directly from that order. It is not a journal and it is not a chatbot.

Each album is a living chapter. Adding, editing, or reordering a memory creates a new timeline cut. The latest screenplay is marked stale until rebuilt from the current timeline, and earlier cuts stay available from the cut picker in the screenplay view.

## What is implemented

- Album library with a seeded cinematic demo album.
- Guided memory capture covering what happened, sensory details, emotions in the moment, an optional photo reference, and optional date/place/people.
- Drag-and-drop chronological timeline plus accessible move-earlier/move-later controls.
- Revisioned source state: additions, edits, director answers, and reordering all increment the album cut.
- One ordered timeline as the only screenplay source of truth.
- Evidence-grounded screenplay generation that uses the ordered memories without replacing supplied facts.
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

Open `http://localhost:3000`. The API runs at `http://localhost:4000`.

The included `.env` selects Ollama. Start Ollama before using AI generation:

```bash
ollama pull qwen3:8b
ollama create elsewhere-qwen3:8b -f ollama/Modelfile
ollama list
pnpm dev
```

The timeline and saved albums work immediately. Director and screenplay generation can take several minutes on an 8B local model.

To use the seeded no-model experience, set `AI_PROVIDER=demo`. To use OpenAI, set `AI_PROVIDER=openai` and add `OPENAI_API_KEY`.

Check provider health:

```bash
curl http://localhost:4000/health
curl http://localhost:4000/v1/ai/status
```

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
