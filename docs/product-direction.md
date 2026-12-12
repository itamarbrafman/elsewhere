# Elsewhere: product direction

## The direction since 2026-12-12

The heart of Elsewhere is the director: a storyteller who draws a memory out of the person with one careful question at a time, the way a theatre director uses sense memory with an actor. What the director makes is a **memory notebook**, honest raw material for one memory that the person can see, play with and correct. Outputs are ways of telling the notebook. The main one is a short second-person story that leaves the memory in the listener's imagination; the screenplay is one export among others. The product should feel simple and gentle, with a hazy-memory feel.

This phase does not change models (`gemma4:12b` stays the default, and `demo` runs everything). It works on everything around the model, so that a better model later only makes good output better. See `docs/notebook-plan.md` for what was built and `DIRECTOR_MASTER_PROMPT.md` for the director's rules.

How this answers the review below:
- **The contradiction between "never invent" and the screenplay format** is resolved by making the notebook the primary object. Imagined lines are allowed only as connective texture, are shown faint, and are checked in code.
- **The director's questions are the strongest part**, so they are now the whole first experience: about five questions, then the notebook.
- **Input effort** is one line, with the director asking for the rest.
- **The end product** is a story you can hear, which is shorter and more personal than a screenplay.

---

The review below was written on 2026-11-19 after a full look at the project, ordered by importance.

## Where the product stands

- The engineering is a solid prototype. The product idea is unproven: no real set of memories has been run through it.
- The core promise, "never invent facts", conflicts with the screenplay format, which is mostly dialogue and action nobody remembers word for word. The seeded demo screenplay itself invents a fact ("London" where the memory says "overseas").
- Nothing in the code enforces that promise. It lives only in the prompt.
- The director's questions are the strongest part of the experience.
- A screenplay is an unusual final format for most people, and adding a memory takes real writing effort.

## Suggestions

### 1. Test the idea before building more
Put 5–10 real sets of memories through it and judge: does this feel like my memory became a film? Every other decision depends on that answer.

### 2. Fix the core contradiction openly
- Mark every line as **remembered** or **imagined**, so the user sees where memory ends and the film begins.
- Let the user keep, rewrite, or correct each imagined line. A correction ("what really happened") becomes new source material, so the screenplay gets more accurate as you work with it.

### 3. Make the director's questions the main experience
A short, calm, guided session: you're asked a question, you remember, and the film builds up as you go. The screenplay is the reward for remembering, not a form to fill in first. This revisits the old "no interview mode" rule.

### 4. Lower the effort to put a memory in
- **Voice:** speak instead of type.
- **Quick capture:** say or paste everything at once and have it split into separate memories.
- **Photos first:** start from a photo and let the director ask about it.
- **Short answers:** a memory can start as one line and grow through the questions.

### 5. Give it an end product people want to keep or share
In rough order of effort: a typeset PDF / script book, an illustrated storyboard from the existing illustration briefs, a short narrated audio or video piece.

### 6. Pick one audience
- **Gifts** (wedding, birthday, retirement, memorial): clear moment to pay, printed or illustrated output fits.
- **Writers** mining their own life: value the questions and an editable script.
- **Family archive** (a grandparent's stories): voice input and privacy matter most.

Leaning: gifts or family stories. "Nothing is invented without you knowing" becomes a trust feature there.

### 7. Turn privacy into a selling point, or drop it
Either make "your memories never leave your device" a headline feature and accept local-model limits, or go cloud-first for quality and make privacy an explicit choice. Half of each is the weakest position.

## Status

| # | Suggestion | Status |
|---|---|---|
| 1 | Test with real memories | Not started |
| 2 | Remembered / imagined lines | Implemented 2026-11-19 |
| 3 | Director session as the main experience | Implemented 2026-11-19; per-memory session with a notebook, 2026-12-12 |
| 4 | Easier input | Implemented 2026-11-19 |
| 5 | Shareable end product | Second-person story with read-aloud, 2026-12-12; printable and audio versions not started |
| 6 | Pick one audience | Not started |
| 7 | Privacy positioning | Not started |
