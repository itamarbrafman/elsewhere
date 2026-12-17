# Elsewhere architecture

## Product invariant

Elsewhere's main path is **one memory → remembering session → memory notebook → story**. The director asks one short question at a time and keeps a private working guess at what the memory is about. The notebook is the honest raw material for one memory, and every line carries a certainty the person can see and correct. Outputs are tellings of the notebook: the second-person story by default, and the screenplay as an export built from the notebooks of an album in timeline order.

The target question is: "Did this bring my memory back a little clearer, without inventing anything I didn't know about?"

## State model

An album owns:

1. **Source:** ordered memories (what happened, sensory details, emotions, photo, optional date, place and people) and answered director notes, including corrections and confirmations from the notebook. Every source change increments `album.revision`.
2. **Notebooks** (`album.notebooks`, one per memory): title, people, moments of lines with certainty `remembered | hazy | imagined`, an `elicited` flag, an optional review (`confirmed | corrected`), quoted words only when the person gave them, `removedLines` and `removedPeople`, and the one open *Not quite* question. A notebook has its own `revision`. It is *behind* (`isNotebookBehind`) when its memory was edited or answered after it was written.
3. **Outputs:** the story (`notebook.story`) records the notebook revision it was told from and is stale after that. The screenplay records `albumRevision` and `notebookRevisions`, and is stale when either moves on. The previous 20 screenplay cuts are kept.
4. **Director's private subtext** (`album.directorPrivate`): stored with the album and stripped from every API response by a `preSerialization` hook in `routes/album-routes.ts`.

| Action | album.revision | notebook.revision |
|---|---|---|
| Add, edit, reorder or delete memories; answer a director question or edit an answer | +1 | n/a |
| Build or rebuild a notebook | no change | +1 (starts at 1) |
| *Not quite* answer, *That's true*, fix or remove a person | +1 | +1 |
| *Remove* a line | no change | +1 |
| Ask the next question, open *Not quite*, tell the story | no change | no change |

Deleting a memory removes its notebook and story, the director's subtext for it, and the director questions that were only about it (or whose answer became it); questions shared with other memories just lose its id. The analysis and screenplay are not rewritten: they show as behind until the director reads again or the screenplay is rewritten, and earlier screenplay cuts keep their scenes.

Every change sends `If-Match: "<album revision>"`, and a stale view gets a 409 and reloads.

## Request flow

```text
Next.js (remember-flow and narrative-studio containers)
  -> typed service + Zod response validation (services/album-service.ts)
  -> Fastify album route
  -> memory director / notebook / story / screenplay service
  -> structured agent (Ollama, LM Studio, OpenAI) or the service's demo fallback
  -> provenance checks in code
  -> AlbumRepository -> atomic local JSON file
```

The browser never receives provider credentials or the director's subtext, and never calls model APIs directly.

Every page has its own address, so back and forward work. One optional catch-all route (`app/[[...path]]/page.tsx`) renders the client app. `hooks/use-app-route.ts` parses and writes the path with `history.pushState`:

| Path | Page |
| --- | --- |
| `/` | Share one memory |
| `/albums/:albumId/new-memory` | Share one memory, with that album chosen |
| `/albums/:albumId/memories/:memoryId` | Remembering session (`/notebook`, `/story` for the later pages) |
| `/albums/:albumId` | Albums and timeline (`?memory=:memoryId` opens that memory below the line) |
| `/albums/:albumId/screenplay` | Screenplay |
| `/albums/:albumId/questions` | Between the memories: the director's album-wide questions |

Dialogs (new album, add memory, quick capture, delete) are not in the address. A memory's session, notebook and story show a breadcrumb trail (album › memory › page) that leads back to the album with that memory open.

## Agent topology

All agents share `agents/director-master-prompt.ts` (mirrored in `DIRECTOR_MASTER_PROMPT.md`). Each returns Zod-validated structured output, and the local runner retries once with the validation errors.

- **Memory Director** (`POST /albums/:id/memories/:memoryId/director/next`): returns `{ subtext, lingerOn, approach, question }`. The schema is built per call and rejects a question that names something the person never gave (`unsuppliedNames`), states what the memory is about, or is not a single question.
- **Memory Notebook** (`POST …/notebook`): drafts the title, people and moments. The service then checks every line in code (`checkCertainty`, `isElicited`, `isQuotedInEvidence`, `matchesRemoved`), keeps reviewed lines exactly, and drops removed lines and statements of meaning.
- **Second Person Story** (`POST …/notebook/story`): drafts the paragraphs. Sentences that bring back a removed line or a name the notebook never had are dropped.
- **Screenplay Beat Outline** then **Screenplay Scene** (`POST /albums/:id/screenplay`): one outline call, then one call per scene. The scene schema is built per scene and requires a dialogue line from everyone named on its memories. Any memory without a current notebook gets one first.
- **Narrative Director** (`POST /albums/:id/direct`): the album-wide reading and its questions, shown as **Between the memories**. These questions have `memoryId: null` (`isAlbumQuestion`); a memory's **remembering session** asks its own questions with `memoryId` set. A new reading replaces only the album's unanswered questions, never one waiting in a remembering session, and neither page shows the other's questions.
  Its reading also gives each memory a **light** (a fixed palette: dawn, amber, gold, rose, dusk, sea, moss, silver) and a short secondary title made of details the person supplied. Code keeps a subtitle only when the memory's own words back it; otherwise, and for memories added after the reading, `fallbackMemoryLighting` in contracts picks a steady light and a supplied detail. The album page shows them on a horizontal timeline: hovering a memory lights it and shows its secondary title, and choosing it opens the whole memory below the line.
- **Memory Splitter** (`POST /memory-drafts`): splits a long account into memories in the person's own words.

In `demo` mode each service uses its own deterministic fallback: a question bank ordered by sense, a notebook made of the person's sentences turned into second person (quotes kept verbatim), and a story told from the notebook.

## Persistence

Milestone 1 uses `FileAlbumRepository`. It validates every write, serializes writes through a queue, writes to a temporary file, and atomically renames the result. `InMemoryAlbumRepository` makes API behavior testable without filesystem coupling.

Before multi-user deployment, replace this adapter with transactional PostgreSQL storage and add ownership checks, optimistic revision conflicts, encryption for original memory text, export, selective forgetting, and deletion.

## Deliberate boundaries

- The current implementation generates illustration briefs, not final scene pixels.
- The director may elevate framing, rhythm, juxtaposition, and subtext; it may not replace names, places, events, chronology, objects, actions, or outcomes with invented alternatives.
- Missing connective material remains missing unless the user adds it to a memory.
- A notebook, story or screenplay is a telling, never a replacement for source memories. Removed lines never return in any telling.
- The subtext steers choices; no user-visible text may state it.
- Old cuts remain inspectable. New memories are allowed to reshape the meaning of earlier scenes.
- Authentication and cloud storage are intentionally deferred until the deployment audience is known.

## Recommended milestones

### Milestone 2 — Editorial control

- More tellings of a notebook: a printable page, an audio piece, a letter to someone in it.
- Memory deletion, album and notebook export, and scene-level privacy controls.
- Multiple named screenplay cuts per album with side-by-side comparison.
- Optimistic reordering so concurrent edits cannot overwrite chronology.

### Milestone 3 — Production persistence and jobs

- Accounts, ownership checks, encrypted PostgreSQL source storage, and audit history.
- Durable generation jobs with progress, cancellation, idempotency, and retry budgets.
- Streaming progress for slower local and cloud generations.

### Milestone 4 — Visual continuity and long-form series craft

- Illustration generation from the existing scene briefs.
- Character and location reference boards carried across cuts.
- Episode/season planning above albums, with motif and payoff tracking.
- Continuity evals for chronology, invented evidence, voice, repeated imagery, and dramatic causality.
