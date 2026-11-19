import type { z } from 'zod';
import { albumScreenplayOutputSchema, directorOutputSchema } from './narrative-schemas.js';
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

Read the ordered album as a director preparing the next interview beat.
Return an evidence-bound analysis of the causal spine, emotional movement, recurring cinematic anchors, narrative gaps, and character threads.
Then ask exactly one question: the single missing image, transition, behavior, silence, context, or emotional fact that would most improve the film now.
State the supplied observation that led to the question. Use only supplied memory ids. Priority 1 means ask now; 5 means low priority.`,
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
Build setup, causality, reversal, and a final image through the ordered memories. Do not add names, locations, events, outcomes, relationships, possessions, or quotations that the user did not provide.
List the exact supplied details grounding each scene. Reference only supplied memory ids. If the evidence cannot support a scene, do not invent it.`,
  outputType: albumScreenplayOutputSchema,
} satisfies StructuredAgentDefinition<typeof albumScreenplayOutputSchema>;
