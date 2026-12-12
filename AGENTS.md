# Elsewhere engineering guidance

- Read `DIRECTOR_MASTER_PROMPT.md` before changing product behavior, generation prompts, memory capture, or director flows.
- Read `docs/product-direction.md` for why the product works the way it does.
- Keep frontend HTTP access in `apps/web/src/services`; containers should not call `fetch` directly.
- Add shared request and response shapes to `packages/contracts` before implementing either side.
- Keep OpenAI calls in backend services or agents. Never expose `OPENAI_API_KEY` to the web app.
- Treat ordered source memories and screenplay cuts as different data classes.
- Prefer code-orchestrated agent workflows and Zod structured output for predictable generation stages.
- Every user-visible async action needs a pending, empty, and error state.
- Screenplays are revisioned artifacts and must never mutate source memories implicitly.
- Every source change—including chronology and director answers—increments `album.revision`.
- The remembering session (one director question at a time) is the main experience. It is not a free-form chat.
- The product path: album → remembering session (memories + director questions) → ordered timeline → screenplay → line review.
- The ordered memory timeline is the only screenplay source of truth. Supplied facts are binding evidence.
- Every screenplay line is labelled `remembered` or `imagined`. Imagined material may never contradict the evidence, and a "remembered" label the model cannot back with the user's words is downgraded in code (`services/provenance.ts`).
- A user's correction of a screenplay line is source material: it is stored as an answered `correction` note and bumps `album.revision`.
- Photos stay on the local machine and are never sent to a model.
- Run `pnpm typecheck`, `pnpm test`, `pnpm lint`, and `pnpm build` before handing off changes.
