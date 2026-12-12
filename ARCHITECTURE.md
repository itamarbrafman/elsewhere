# Elsewhere architecture

## Product invariant

Elsewhere's path is album → remembering session → ordered timeline → screenplay → line review. The primary object is a memory album, not a conversation. The timeline is the source of truth. The remembering session asks one director question at a time; answers enrich memories or become new ones. Every screenplay line is labelled remembered or imagined, and the user's corrections flow back into the source.

The target question is: “Does this feel like a living film that could only come from this person’s memories?”

## State model

An album owns two primary layers:

1. **Source cut** — ordered memories containing what happened, sensory details, emotions, photo reference, and optional scene coordinates.
2. **Screenplay cut** — a cinematic artifact derived from an exact album revision.

Adding or editing a memory or reordering the timeline increments `album.revision`. Screenplays record the revision they used and are marked stale when the timeline changes.

## Request flow

```text
Next.js studio
  -> typed service + Zod response validation
  -> Fastify album route
  -> album/director/screenplay service
  -> structured agent adapter (OpenAI, Ollama, LM Studio, or demo)
  -> AlbumRepository
  -> atomic local JSON file
```

The browser never receives provider credentials and never calls model APIs directly.

## Agent topology

### Screenplay Director

Reads only the current ordered memory timeline plus non-factual album framing. It returns a multi-scene screenplay with filmable action, dialogue, and visual description. Supplied facts are binding. The service rejects scenes without valid source-memory identifiers and derives grounding directly from stored memories.

Workflow control stays in TypeScript. Zod schemas define both model output and persistent application state. Local structured responses receive one repair attempt before an actionable provider error is returned.

## Persistence

Milestone 1 uses `FileAlbumRepository`. It validates every write, serializes writes through a queue, writes to a temporary file, and atomically renames the result. `InMemoryAlbumRepository` makes API behavior testable without filesystem coupling.

Before multi-user deployment, replace this adapter with transactional PostgreSQL storage and add ownership checks, optimistic revision conflicts, encryption for original memory text, export, selective forgetting, and deletion.

## Deliberate boundaries

- The current implementation generates illustration briefs, not final scene pixels.
- The director may elevate framing, rhythm, juxtaposition, and subtext; it may not replace names, places, events, chronology, objects, actions, or outcomes with invented alternatives.
- Missing connective material remains missing unless the user adds it to a memory.
- A screenplay is an interpretation, never a replacement for source memories.
- Old cuts remain inspectable. New memories are allowed to reshape the meaning of earlier scenes.
- Authentication and cloud storage are intentionally deferred until the deployment audience is known.

## Recommended milestones

### Milestone 2 — Editorial control

- Multiple named screenplay cuts per album with side-by-side comparison.
- Accept/reject controls for director interpretations and suggested motifs.
- Memory deletion, album export, and scene-level privacy controls.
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
