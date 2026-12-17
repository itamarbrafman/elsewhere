import type { z } from 'zod';
import {
  directorOutputSchema,
  memoryDirectorOutputSchema,
  memorySplitOutputSchema,
  notebookOutputSchema,
  screenplayOutlineOutputSchema,
  screenplaySceneOutputSchemaFor,
  storyOutputSchema,
} from './narrative-schemas.js';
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
For every memory, add one memoryLights entry: the light it is remembered in (dawn, amber, gold, rose, dusk, sea, moss or silver), and a
subtitle of three to seven concrete words made from details the person supplied for that memory (an image, a sound, a gesture).
A subtitle never says what the memory means, is about or shows, and adds no new names, places or events.
Then ask one to three different questions, most valuable first: missing images, transitions, behavior, silences, context, or emotional facts that would most improve the film now.
Use approach "expand" for memories marked short and "photo" for memories marked as having a photo.
Keep each question short and easy to answer. State the supplied observation that led to each question.
Refer to memories by what happened in them, never by id: ids belong only in relatedMemoryIds.
Use only supplied memory ids. Priority 1 means ask now; 5 means low priority.`,
  outputType: directorOutputSchema,
} satisfies StructuredAgentDefinition<typeof directorOutputSchema>;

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

export const memoryDirectorAgent = {
  name: 'Memory Director',
  modelRole: 'narrative',
  instructions: `${directorMasterPrompt}

You are in a remembering session about ONE memory. Read the memory, every answer so far, and your previous private subtext.
1. Update "subtext": your private working guess at what this memory is really about, in a few plain words. It is never shown.
2. Choose "lingerOn": the one supplied detail the notebook should linger on, quoted from the person's words, or null.
3. Ask the next question. Exactly one question, one short sentence, ending with "?".
   - Favour the senses (smell, light, temperature, sound, what the hands were doing), then the people (who was there, what they wore,
     what they said), then the edges of the frame (just before, just after, just outside).
   - Let the subtext choose where to look, but never say it. Never ask what the memory means or how it shaped them.
   - Never assume a detail the person has not given: no new names, places, objects, weather, times, events, or actions inside the
     question. Wrong: "How did her hands feel as she handed you the bag?" when they never said she handed it.
     Right: "What were her hands doing?"
   - Do not repeat an approach listed in approachesUsed unless every approach has been used. Never ask for something already answered.
   - Never ask about anything in removedLines.
4. "approach" names what the question reaches for.`,
  outputType: memoryDirectorOutputSchema,
} satisfies StructuredAgentDefinition<typeof memoryDirectorOutputSchema>;

export const notebookAgent = {
  name: 'Memory Notebook',
  modelRole: 'narrative',
  instructions: `${directorMasterPrompt}

Write the memory notebook for ONE memory from the person's own words: the memory, their answers to your questions, and their corrections.
- "title": two to six concrete words that quietly carry your private subtext without naming it (for example "The Coat He Gave You").
- "people": everyone named in the memory or the answers, and nobody else.
- "moments": the memory in order, as two to six short moments. Each moment is one to five lines that read like stage directions:
  second person, present tense, one image or action per line.
- Put every supplied detail somewhere, staying close to the person's own words. Linger on the detail named in lingerOn and end on the moment
  your subtext points to.
- Label each line: "remembered" when the person's words back it, "hazy" when they said they were unsure, "imagined" when you added it to connect
  things. Imagined lines add texture only (light, posture, a small gesture): never names, places, jobs, or events.
- "spoken": only when the person gave someone's words word for word; otherwise null. Never invent dialogue.
- Never write any line listed in removedLines, even reworded. Keep lines listed in keptLines exactly as they are.
- Never state what the memory means or is about.`,
  outputType: notebookOutputSchema,
} satisfies StructuredAgentDefinition<typeof notebookOutputSchema>;

export const storyAgent = {
  name: 'Second Person Story',
  modelRole: 'narrative',
  instructions: `${directorMasterPrompt}

Tell the memory notebook as a short second-person story, about two minutes read aloud (250 to 350 words), in three to six paragraphs.
- Use only the notebook. Follow its moments in order. Every remembered line should be felt in the story.
- Do not copy the notebook line by line. Weave the lines into living prose: vary the rhythm, let a detail return, slow down on the moment
  that matters, and fill the space between remembered beats with texture (light, breath, posture, the weight of things, small gestures).
- Never repeat a sentence or a detail you have already told.
- Hazy lines stay hazy in the telling ("maybe it was raining", "you think someone laughed").
- Imagined lines may add texture, but never new names, places, jobs, or events, and never contradict the notebook.
- Quote spoken words only exactly as the notebook gives them.
- Carry the private subtext through what you dwell on and where you end, never by stating it. End on the lingerOn detail if there is one.
- Leave the memory in the listener's imagination: no moral, no summary, no "you realise".
- "title" is the notebook's title unless a shorter version of it reads better.`,
  outputType: storyOutputSchema,
} satisfies StructuredAgentDefinition<typeof storyOutputSchema>;

export const screenplayOutlineAgent = {
  name: 'Screenplay Beat Outline',
  modelRole: 'narrative',
  instructions: `${directorMasterPrompt}

Plan a screenplay from memory notebooks given in timeline order. Do not write dialogue yet.
- Two to six scenes in timeline order, each grounded in one or more notebooks ("sourceMemoryIds" uses only the supplied memory ids).
- Each scene has a proper INT./EXT. slugline (use only places the notebooks give; otherwise a plain description such as "A KITCHEN").
- Each scene lists its beats in order: one short sentence per moment, and "people": who is present in that beat. The person remembering is ME.
  Everyone named in a scene's notebooks must appear in at least one of its beats.
- Never use removed lines. Add no new names, places, jobs, or events.`,
  outputType: screenplayOutlineOutputSchema,
} satisfies StructuredAgentDefinition<typeof screenplayOutlineOutputSchema>;

export const screenplaySceneAgent = {
  name: 'Screenplay Scene',
  modelRole: 'narrative',
  instructions: `${directorMasterPrompt}

Write ONE screenplay scene from its beat outline and its notebooks. Write the beats in order; each beat becomes action and dialogue.
- Stage every remembered and hazy notebook line as action, close to its words, labelled "remembered". Hazy lines stay uncertain in the action.
- Dialogue: the person remembering is ME. Everyone listed in requiredSpeakers must say at least one line under their own name.
  Anyone unnamed speaks only under a plain label from the evidence (STRANGER, VOICE). The scene needs at least three dialogue lines.
- People talk to each other about what is in front of them: the place, the weather, the food, the thing in their hands. Short, spoken, in subtext.
- Words the person gave are "remembered"; all other dialogue is "imagined" and adds no new names, places, jobs, events, or relationships.
- Never write a removed line. Use "parenthetical" only for a short delivery cue, otherwise null.
- Never write labels or ids inside the text.`,
  outputType: screenplaySceneOutputSchemaFor([]),
} satisfies StructuredAgentDefinition<ReturnType<typeof screenplaySceneOutputSchemaFor>>;
