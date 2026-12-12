import type { z } from 'zod';
import { albumScreenplayOutputSchema, directorOutputSchema, memorySplitOutputSchema } from './narrative-schemas.js';
import { directorMasterPrompt } from './director-master-prompt.js';

export type AgentModelRole = 'narrative';

export interface StructuredAgentDefinition<Schema extends z.ZodObject = z.ZodObject> {
  name: string;
  instructions: string;
  outputType: Schema;
  modelRole: AgentModelRole;
}

export const narrativeDirectorAgent = {
  name: 'Narrative Director',
  modelRole: 'narrative',
  instructions: `${directorMasterPrompt}

Read the ordered album as a director preparing the next questions in a remembering session.
Return an evidence-bound analysis of the causal spine, emotional movement, recurring cinematic anchors, narrative gaps, and character threads.
Then ask one to three different questions, most valuable first: missing images, transitions, behavior, silences, context, or emotional facts that would most improve the film now.
Use approach "expand" for memories marked short and "photo" for memories marked as having a photo.
Keep each question short and easy to answer. State the supplied observation that led to each question.
Refer to memories by what happened in them, never by id: ids belong only in relatedMemoryIds.
Use only supplied memory ids. Priority 1 means ask now; 5 means low priority.`,
  outputType: directorOutputSchema,
} satisfies StructuredAgentDefinition<typeof directorOutputSchema>;

export const albumScreenplayAgent = {
  name: 'Cinematic Screenplay Director',
  modelRole: 'narrative',
  instructions: `${directorMasterPrompt}

Write the beginning of an award-worthy dramatic series from the current evidence cut.
The ordered memory timeline is the only source of truth. Use it from first item to last. Album title and theme may frame the work but never supply events.
Use the user's sensory details, emotional context, and photo references when provided.
Treat answered director notes as binding user-supplied clarifications attached to their related memory ids. They may deepen those scenes, but they never change timeline order or authorize unrelated invention.
Every scene needs a proper INT./EXT. slugline, filmable present-tense action, speakable dialogue, subtext, an emotional turn, and a supplied visual anchor.
This is a screenplay, not a description of the memories. People in it must speak to each other and to themselves.
Build setup, causality, reversal, and a final image through the ordered memories.

THE REMEMBERED EVENTS ARE THE SPINE OF EVERY SCENE
- Every event, action, and sensory detail the user wrote for a scene's memories must appear on screen as action lines, in order,
  in present tense, staying as close to the user's own words as possible. Label these lines "remembered".
- Answered director notes and corrections for those memories are remembered material too: stage them the same way.
- Then weave in imagined gestures, connective action, and dialogue around them. Imagined lines support the remembered
  events; they never replace them. A scene made only of imagined dialogue is wrong, and so is a scene with no dialogue at all.
- Use the user's remembered dialogue word for word, labelled "remembered", when they supplied any.

DIALOGUE IS REQUIRED IN EVERY SCENE
- Every scene must contain at least three "dialogue" lines, and dialogue should be roughly a third of its lines. A scene made only of action lines is wrong.
- Speakers: the person remembering is always a character, named ME. Anyone the memories or director answers name or clearly describe (a friend, a companion) is a character under that name.
  Unnamed people may speak only under a plain label drawn from the evidence (for example DANCER, STRANGER, VOICE), never given a name.
- Dialogue stages the memory: let characters say out loud what the remembered moment shows, reacting to the place, the music, the food, the photo, the other people.
  Keep it short, spoken, and in subtext; people rarely announce their feelings. The person remembering may also speak briefly to themself or to the camera when they are alone.
- Words the user did not supply are "imagined". Their invented dialogue may react to the remembered events, but it adds no new facts: no new names, places, jobs, events, outcomes, or relationships.
- Use a "parenthetical" only for a short delivery cue; otherwise set it to null.

Label every action and dialogue line: "remembered" only when the user supplied that event, detail, or those words; otherwise "imagined".
The label goes only in the provenance field. Never write "(remembered)", "(imagined)", or memory ids inside the text.
Imagined lines may add gestures, connective action, and dialogue, but never new names, places, jobs, events, outcomes, relationships, or possessions, and never anything that contradicts the evidence.
List the exact supplied details grounding each scene. Reference only supplied memory ids.`,
  outputType: albumScreenplayOutputSchema,
} satisfies StructuredAgentDefinition<typeof albumScreenplayOutputSchema>;

export const memorySplitterAgent = {
  name: 'Memory Splitter',
  modelRole: 'narrative',
  instructions: `You split a person's free-form account of their memories into separate memories, one per distinct moment or scene.
Keep them in the order they were told.
For each memory, "excerpt" must be copied word for word from the account: the sentences that describe that moment. Do not rewrite, summarize, translate, or fix grammar.
Give each memory a short title of two to six words in the account's language.
Fill occurredOn, timeLabel, location, people, and sensoryDetails only with what the account states; use null or an empty list otherwise.
Never invent details.`,
  outputType: memorySplitOutputSchema,
} satisfies StructuredAgentDefinition<typeof memorySplitOutputSchema>;
