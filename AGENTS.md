# Elsewhere engineering guidance

- Read `DIRECTOR_MASTER_PROMPT.md` before changing product behavior, generation prompts, memory capture, or director flows.
- Keep frontend HTTP access in `apps/web/src/services`; containers should not call `fetch` directly.
- Add shared request and response shapes to `packages/contracts` before implementing either side.
- Keep OpenAI calls in backend services or agents. Never expose `OPENAI_API_KEY` to the web app.
- Treat ordered source memories and screenplay cuts as different data classes.
- Prefer code-orchestrated agent workflows and Zod structured output for predictable generation stages.
- Every user-visible async action needs a pending, empty, and error state.
- Screenplays are revisioned artifacts and must never mutate source memories implicitly.
- Every source change—including chronology and director answers—increments `album.revision`.
- Never introduce a chat or separate director-interview surface.
- Keep the visible product to one path: album → guided memory → ordered timeline → screenplay.
- The ordered memory timeline is the only screenplay source of truth. Preserve supplied facts as binding evidence and never replace missing facts with cinematic invention.
- Run `pnpm typecheck`, `pnpm test`, `pnpm lint`, and `pnpm build` before handing off changes.
