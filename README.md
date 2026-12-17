# Elsewhere

Elsewhere is a director for one memory at a time. You share a memory in a line or two, and the director draws it out with one careful question at a time, the way a theatre director uses sense memory with an actor. What comes back is a **memory notebook**: honest raw material you can see, play with and correct. The notebook is then told as a short second-person story ("You are standing by the door…"). A screenplay is one export among others. It is not a journal and it is not a chatbot.

## What is implemented

- **Remember (the default view):** share one memory, answer a few short questions about the senses, the people and the edges of the frame, then see your notebook and hear your story. After five answers the director offers the notebook; you can keep going. Dictation works on every text box.
- **Private subtext:** after each answer the director keeps a working guess at what the memory is really about. It steers the next question, the notebook's title and what it lingers on. It is stored on the server and never sent to the browser.
- **The memory notebook:** a title, a strip of the people in it, and moments written like stage directions. Every line is `remembered`, `hazy` (you said you were unsure) or `imagined` (added to connect things). The labels are checked in code (`apps/api/src/services/provenance.ts`): an unbacked `remembered` becomes `imagined`, one backed only by a hedged sentence becomes `hazy`, quotes you didn't give are dropped, and details that came back only because the director asked are flagged.
- **Corrections without forms:** tap a line for *Not quite* (one director question about that line; your answer replaces it and becomes source material) or *Remove* (the line dissolves, and nothing ever brings it back). Imagined lines also offer *That's true*. Tap a name to fix or remove it.
- **The story:** about two minutes read aloud, built only from the notebook. Hazy stays hazy. Read-aloud uses an on-device voice only. A story is marked stale when its notebook changes.
- **Screenplay export:** told from the notebooks in timeline order: a beat outline first, then dialogue per scene. A scene in which someone named on its memories never speaks is rejected and retried once. Lines are labelled remembered or imagined and can be kept, rewritten or corrected.
- **Where a memory lives:** above the memory, "You can choose a memory album if you want." opens a choice of one of your albums or a new one you name. Without a choice, Begin keeps the memory with your scattered memories (the default "Memories" album). Opening Remember from an album in the menu starts with that album chosen.
- **Out of the way but still there:** albums, a horizontal drag-and-drop timeline (each memory lit in the light the director sees it in), album-wide director questions, quick capture that splits a long account into memories, local photos (never sent to a model), and deleting an album or a single memory. An opened memory on the timeline links to its notebook and story.
- **The hazy-memory feel:** warm paper by day and dusk at night, faint film grain, soft light leaks, text that fades in from a slight blur. Imagined lines are faint, italic and drift slightly; corrected lines sharpen. `prefers-reduced-motion` turns the motion off.
- Revisions everywhere: every source change increments `album.revision` and every change sends `If-Match`. Notebooks have their own revision, and stories and screenplays record the revisions they were told from.
- Provider-neutral structured AI: Ollama (default, `gemma4:12b`), LM Studio, OpenAI, or deterministic demo mode, which runs the whole flow with canned questions, notebook and story.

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

- Output quality depends heavily on the model. This phase perfects everything around the model; the default stays `gemma4:12b`. Each director question, notebook, story and screenplay scene is a separate local call, so the screenplay export in particular can take several minutes.
- The app has no Anthropic/Claude provider. Supported providers are OpenAI, Ollama, LM Studio, and demo mode.
- Dictation uses the browser's speech recognition. The web app's `Permissions-Policy` header in `apps/web/next.config.ts` must allow `microphone=(self)` or Chrome refuses the mic.
- Deleting an album or a memory does not remove its uploaded photo files from disk.
- Read-aloud only appears when the browser has an on-device voice.

## Main code surfaces

```text
apps/web/src/
  containers/remember-flow/     Share → questions → notebook → story (the default view)
  containers/narrative-studio/  Albums, timeline, album-wide questions, screenplay
  hooks/                        React Query server-state workflows
  services/                     Validated HTTP boundary

apps/api/src/
  agents/                       Director schemas, prompts, structured runner
  repositories/                 File and in-memory album persistence
  routes/                       Album HTTP API
  services/                     Album revisions, memory director, notebook, story, screenplay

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
