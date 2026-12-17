import { z } from 'zod';

export const aiProviderStatusSchema = z.object({
  provider: z.enum(['demo', 'openai', 'ollama', 'lmstudio']),
  mode: z.enum(['demo', 'cloud', 'local']),
  model: z.string().nullable(),
  ready: z.boolean(),
  availableModels: z.array(z.string()),
  message: z.string(),
});

export const emotionalBeatSchema = z.enum([
  'arrival',
  'connection',
  'wonder',
  'pressure',
  'rupture',
  'choice',
  'loss',
  'revelation',
  'return',
  'aftermath',
]);

export const albumMemorySchema = z.object({
  id: z.string(),
  albumId: z.string(),
  title: z.string().min(1),
  sourceText: z.string().min(3),
  occurredOn: z.string().nullable(),
  timeLabel: z.string().nullable(),
  location: z.string().nullable(),
  people: z.array(z.string()),
  sensoryDetails: z.array(z.string()),
  emotionalContext: z.string().nullable().default(null),
  photoReference: z.string().nullable().default(null),
  photoId: z.string().nullable().default(null),
  rememberedImage: z.string().nullable().default(null),
  factualAnchors: z.array(z.string()).default([]),
  emotionalBeat: emotionalBeatSchema,
  emotionalIntensity: z.number().int().min(1).max(5),
  turningPoint: z.boolean(),
  position: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const directorApproachSchema = z.enum([
  'image',
  'transition',
  'sensory_detail',
  'behavior',
  'silence',
  'direct_emotion',
  'expand',
  'photo',
  'correction',
  'smell',
  'light',
  'temperature',
  'sound',
  'hands',
  'who',
  'wearing',
  'said',
  'before',
  'after',
  'outside_frame',
  'not_quite',
  'confirmation',
]);

export const directorNoteSchema = z.object({
  id: z.string(),
  type: z.enum(['missing_scene', 'emotional_beat', 'context', 'causality', 'character', 'payoff']),
  question: z.string(),
  whyItMatters: z.string(),
  relatedMemoryIds: z.array(z.string()),
  approach: directorApproachSchema.default('sensory_detail'),
  observation: z.string().default(''),
  priority: z.number().int().min(1).max(5).default(3),
  status: z.enum(['open', 'answered', 'dismissed']),
  response: z.string().nullable(),
  /** Set when the answer was added to the timeline as its own memory instead of as a clarification. */
  becameMemoryId: z.string().nullable().default(null),
  /** The memory whose remembering session asked this question. Album-level questions leave it null. */
  memoryId: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/**
 * The light the director sees a memory in, from a fixed palette so code (not the model) decides the colour. The
 * timeline lights a memory in it on hover.
 */
export const memoryLightSchema = z.enum(['dawn', 'amber', 'gold', 'rose', 'dusk', 'sea', 'moss', 'silver']);

/** How one memory appears on the timeline: its light and a short secondary title made of details the person gave. */
export const memoryLightingSchema = z.object({
  memoryId: z.string(),
  light: memoryLightSchema,
  subtitle: z.string(),
});

export const narrativeAnalysisSchema = z.object({
  basedOnRevision: z.number().int().positive(),
  thesis: z.string(),
  causalSpine: z.array(z.string()).min(2).max(8),
  emotionalArc: z.object({
    openingState: z.string(),
    pressure: z.string(),
    turningPoint: z.string(),
    emergingPayoff: z.string(),
  }),
  motifs: z.array(z.string()).min(2).max(6),
  cinematicAnchors: z.array(
    z.object({
      anchor: z.string(),
      evidence: z.string(),
      memoryIds: z.array(z.string()),
    }),
  ).max(6).default([]),
  narrativeGaps: z.array(
    z.object({
      description: z.string(),
      betweenMemoryIds: z.array(z.string()).max(2),
      whyItMatters: z.string(),
    }),
  ).max(6).default([]),
  characterThreads: z.array(
    z.object({
      name: z.string(),
      dramaticRole: z.string(),
      evolution: z.string(),
      memoryIds: z.array(z.string()),
    }),
  ),
  directorStatement: z.string(),
  memoryLights: z.array(memoryLightingSchema).default([]),
});

/**
 * Where a screenplay line comes from. `remembered` and `imagined` are set at generation time; the rest record
 * the user's review: `kept` (imagined, accepted), `rewritten` (imagined, reworded), `corrected` (replaced with
 * what really happened, which is also stored as source material).
 */
export const lineProvenanceSchema = z.enum(['remembered', 'imagined', 'kept', 'rewritten', 'corrected']);

export const screenplayLineSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('action'), text: z.string(), provenance: lineProvenanceSchema.default('imagined') }),
  z.object({
    type: z.literal('dialogue'),
    character: z.string(),
    parenthetical: z.string().nullable(),
    text: z.string(),
    provenance: lineProvenanceSchema.default('imagined'),
  }),
  z.object({ type: z.literal('transition'), text: z.string() }),
]);

export const albumScreenplaySchema = z.object({
  id: z.string(),
  albumId: z.string(),
  albumRevision: z.number().int().positive(),
  title: z.string(),
  episodeTitle: z.string(),
  logline: z.string(),
  seriesPromise: z.string(),
  directorIntent: z.string(),
  createdAt: z.string(),
  scenes: z.array(
    z.object({
      id: z.string(),
      sequence: z.number().int().positive(),
      title: z.string(),
      slugline: z.string(),
      sourceMemoryIds: z.array(z.string()),
      emotionalTurn: z.string(),
      visualMotif: z.string(),
      groundedDetails: z.array(z.string()).max(10).default([]),
      illustrationPrompt: z.string(),
      lines: z.array(screenplayLineSchema).min(1).max(40),
    }),
  ).min(2).max(8),
  /** Revision of each memory's notebook the screenplay was told from; the cut is stale when any of them moves on. */
  notebookRevisions: z.record(z.string(), z.number().int().positive()).default({}),
});

export const notebookCertaintySchema = z.enum(['remembered', 'hazy', 'imagined']);

export const notebookLineSchema = z.object({
  id: z.string(),
  text: z.string().min(1),
  certainty: notebookCertaintySchema,
  /** The detail came back only because the director asked for it. */
  elicited: z.boolean().default(false),
  review: z.enum(['confirmed', 'corrected']).nullable().default(null),
  /** Words someone actually said, only when the user gave them. */
  spoken: z.object({ speaker: z.string().min(1), words: z.string().min(1) }).nullable().default(null),
});

export const notebookMomentSchema = z.object({
  id: z.string(),
  lines: z.array(notebookLineSchema).max(12),
});

export const notebookStorySchema = z.object({
  notebookRevision: z.number().int().positive(),
  title: z.string().min(1),
  paragraphs: z.array(z.string().min(1)).min(1).max(12),
  createdAt: z.string(),
});

export const memoryNotebookSchema = z.object({
  memoryId: z.string(),
  revision: z.number().int().positive(),
  title: z.string().min(1),
  people: z.array(z.string().min(1)).max(20),
  moments: z.array(notebookMomentSchema).max(12),
  /** Dissolved lines are kept only so no rebuild, story or screenplay brings them back. */
  removedLines: z.array(z.object({ text: z.string(), removedAt: z.string() })).default([]),
  removedPeople: z.array(z.string()).default([]),
  /** The single director question opened by "Not quite", waiting for an answer. */
  openQuestion: z.object({ lineId: z.string(), question: z.string() }).nullable().default(null),
  story: notebookStorySchema.nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** The director's private working guess at what a memory is about. Stored on the server and never sent to the browser. */
export const directorSubtextSchema = z.object({
  memoryId: z.string(),
  subtext: z.string(),
  lingerOn: z.string().nullable().default(null),
  updatedAt: z.string(),
});

export const NOTEBOOK_OFFER_AFTER = 5;
export const MAX_SESSION_QUESTIONS = 8;

export const memoryAlbumSchema = z.object({
  id: z.string(),
  ownerId: z.string(),
  title: z.string(),
  theme: z.string(),
  logline: z.string(),
  status: z.enum(['assembling', 'directing', 'screenplay']),
  revision: z.number().int().positive(),
  palette: z.array(z.string()).length(4),
  createdAt: z.string(),
  updatedAt: z.string(),
  memories: z.array(albumMemorySchema),
  directorNotes: z.array(directorNoteSchema),
  analysis: narrativeAnalysisSchema.nullable(),
  screenplay: albumScreenplaySchema.nullable(),
  previousScreenplays: z.array(albumScreenplaySchema).default([]),
  notebooks: z.array(memoryNotebookSchema).default([]),
  directorPrivate: z.array(directorSubtextSchema).default([]),
});

export const MAX_PREVIOUS_SCREENPLAYS = 20;

export const albumSummarySchema = memoryAlbumSchema.pick({
  id: true,
  title: true,
  theme: true,
  logline: true,
  status: true,
  revision: true,
  updatedAt: true,
}).extend({ memoryCount: z.number().int().nonnegative() });

/** A memory as listed on the share page across all albums, newest first. */
export const recentMemorySchema = z.object({
  albumId: z.string(),
  albumTitle: z.string(),
  memoryId: z.string(),
  title: z.string(),
  createdAt: z.string(),
  hasNotebook: z.boolean(),
});

export const recentMemoriesSchema = z.array(recentMemorySchema);

export const MAX_RECENT_MEMORIES = 40;

export const createAlbumInputSchema = z.object({
  title: z.string().trim().min(2).max(120),
  theme: z.string().trim().min(2).max(160),
  logline: z.string().trim().max(300).default('A chapter waiting to reveal its dramatic shape.'),
});

export const addMemoryInputSchema = z.object({
  title: z.string().trim().min(2).max(140),
  sourceText: z.string().trim().min(3).max(8_000),
  occurredOn: z.string().trim().nullable().default(null),
  timeLabel: z.string().trim().max(100).nullable().default(null),
  location: z.string().trim().max(160).nullable().default(null),
  people: z.array(z.string().trim().min(1).max(100)).max(12).default([]),
  sensoryDetails: z.array(z.string().trim().min(1).max(180)).max(12).default([]),
  emotionalContext: z.string().trim().max(1_000).nullable().default(null),
  photoReference: z.string().trim().max(1_000).nullable().default(null),
  photoId: z.string().trim().max(100).nullable().default(null),
  rememberedImage: z.string().trim().max(500).nullable().default(null),
  factualAnchors: z.array(z.string().trim().min(1).max(300)).max(12).default([]),
  emotionalBeat: emotionalBeatSchema.default('connection'),
  emotionalIntensity: z.number().int().min(1).max(5).default(3),
  turningPoint: z.boolean().default(false),
});

export const updateMemoryInputSchema = addMemoryInputSchema.partial().refine((value) => Object.keys(value).length > 0);

export const reorderMemoriesInputSchema = z.object({
  memoryIds: z.array(z.string()).min(1).refine((ids) => new Set(ids).size === ids.length, 'Memory ids must be unique.'),
});

export const answerDirectorNoteInputSchema = z.object({
  response: z.string().trim().min(2).max(2_000),
  /** Add the answer to the timeline as its own memory, placed after the first related memory. */
  asMemory: z.object({ title: z.string().trim().min(2).max(140) }).nullable().default(null),
});

/** Rewording an answer already given to the director. The answer stays tied to the same question and memory. */
export const editDirectorAnswerInputSchema = z.object({
  response: answerDirectorNoteInputSchema.shape.response,
});

export const addMemoriesInputSchema = z.object({
  memories: z.array(addMemoryInputSchema).min(1).max(30),
});

export const draftMemoriesInputSchema = z.object({
  text: z.string().trim().min(3).max(20_000),
});

export const memoryDraftsSchema = z.object({
  drafts: z.array(addMemoryInputSchema).min(1).max(30),
});

export const photoUploadSchema = z.object({ photoId: z.string() });

export const reviewScreenplayLineInputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('keep'), sceneId: z.string(), lineIndex: z.number().int().nonnegative() }),
  z.object({
    action: z.literal('rewrite'),
    sceneId: z.string(),
    lineIndex: z.number().int().nonnegative(),
    text: z.string().trim().min(1).max(2_000),
  }),
  z.object({
    action: z.literal('correct'),
    sceneId: z.string(),
    lineIndex: z.number().int().nonnegative(),
    text: z.string().trim().min(1).max(2_000),
  }),
]);

export const answerNotQuiteInputSchema = z.object({
  response: z.string().trim().min(2).max(2_000),
});

export const updateNotebookPersonInputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('rename'), name: z.string().trim().min(1).max(100), to: z.string().trim().min(1).max(100) }),
  z.object({ action: z.literal('remove'), name: z.string().trim().min(1).max(100) }),
]);

export const generateScreenplayInputSchema = z.object({
  directorIntent: z.string().trim().min(2).max(1_000).default('Find the pilot episode hiding inside this chronology.'),
});

export type AiProviderStatus = z.infer<typeof aiProviderStatusSchema>;
export type EmotionalBeat = z.infer<typeof emotionalBeatSchema>;
export type AlbumMemory = z.infer<typeof albumMemorySchema>;
export type DirectorNote = z.infer<typeof directorNoteSchema>;
export type NarrativeAnalysis = z.infer<typeof narrativeAnalysisSchema>;
export type MemoryLight = z.infer<typeof memoryLightSchema>;
export type MemoryLighting = z.infer<typeof memoryLightingSchema>;
export type ScreenplayLine = z.infer<typeof screenplayLineSchema>;
export type AlbumScreenplay = z.infer<typeof albumScreenplaySchema>;
export type MemoryAlbum = z.infer<typeof memoryAlbumSchema>;
export type AlbumSummary = z.infer<typeof albumSummarySchema>;
export type RecentMemory = z.infer<typeof recentMemorySchema>;
export type CreateAlbumInput = z.infer<typeof createAlbumInputSchema>;
export type AddMemoryInput = z.infer<typeof addMemoryInputSchema>;
export type UpdateMemoryInput = z.infer<typeof updateMemoryInputSchema>;
export type ReorderMemoriesInput = z.infer<typeof reorderMemoriesInputSchema>;
export type AnswerDirectorNoteInput = z.infer<typeof answerDirectorNoteInputSchema>;
export type EditDirectorAnswerInput = z.infer<typeof editDirectorAnswerInputSchema>;
export type GenerateScreenplayInput = z.infer<typeof generateScreenplayInputSchema>;
export type DirectorApproach = z.infer<typeof directorApproachSchema>;
export type LineProvenance = z.infer<typeof lineProvenanceSchema>;
export type AddMemoriesInput = z.infer<typeof addMemoriesInputSchema>;
export type DraftMemoriesInput = z.infer<typeof draftMemoriesInputSchema>;
export type MemoryDrafts = z.infer<typeof memoryDraftsSchema>;
export type ReviewScreenplayLineInput = z.infer<typeof reviewScreenplayLineInputSchema>;
export type NotebookCertainty = z.infer<typeof notebookCertaintySchema>;
export type NotebookLine = z.infer<typeof notebookLineSchema>;
export type NotebookMoment = z.infer<typeof notebookMomentSchema>;
export type NotebookStory = z.infer<typeof notebookStorySchema>;
export type MemoryNotebook = z.infer<typeof memoryNotebookSchema>;
export type DirectorSubtext = z.infer<typeof directorSubtextSchema>;
export type AnswerNotQuiteInput = z.infer<typeof answerNotQuiteInputSchema>;
export type UpdateNotebookPersonInput = z.infer<typeof updateNotebookPersonInputSchema>;

/** A notebook is behind once its memory was edited or answered after the notebook was last written. */
export function isNotebookBehind(album: MemoryAlbum, notebook: MemoryNotebook): boolean {
  const memory = album.memories.find((item) => item.id === notebook.memoryId);
  if (!memory) return false;
  return (
    memory.updatedAt > notebook.updatedAt ||
    album.directorNotes.some(
      (note) => note.status === 'answered' && note.becameMemoryId === null && note.relatedMemoryIds.includes(memory.id) && note.updatedAt > notebook.updatedAt,
    )
  );
}

/** A notebook output is stale once the notebook has moved past the revision it was told from. */
export function isStoryStale(notebook: MemoryNotebook): boolean {
  return Boolean(notebook.story && notebook.story.notebookRevision < notebook.revision);
}

const createdAt = '2026-07-14T00:00:00.000Z';

export const demoAlbum: MemoryAlbum = memoryAlbumSchema.parse({
  id: 'album-last-summer',
  ownerId: 'local-studio',
  title: 'The Summer We Missed the Train',
  theme: 'Friendship changing shape at the edge of adulthood',
  logline: 'Three friends cross a city through one impossible night, pretending morning will not ask them to choose different lives.',
  status: 'screenplay',
  revision: 3,
  palette: ['#111827', '#7C3AED', '#FB7185', '#FDE68A'],
  createdAt,
  updatedAt: createdAt,
  memories: [
    {
      id: 'memory-platform',
      albumId: 'album-last-summer',
      title: 'The missed train',
      sourceText: 'We reached the platform as the last train pulled away. Nobody admitted whose fault it was. For a minute we just watched our reflections shake in the dark glass.',
      occurredOn: '2019-08-17',
      timeLabel: '11:48 PM',
      location: 'Central station',
      people: ['Maya', 'Jonah'],
      sensoryDetails: ['hot metal rail', 'departure chime', 'rain caught in fluorescent light'],
      emotionalContext: 'Annoyed at first, then strangely relieved that the night was no longer going according to plan.',
      photoReference: null,
      rememberedImage: 'Our three reflections shaking together in the train’s dark windows as it left.',
      factualAnchors: ['We missed the last train', 'Nobody admitted whose fault it was'],
      emotionalBeat: 'rupture',
      emotionalIntensity: 3,
      turningPoint: true,
      position: 0,
      createdAt,
      updatedAt: createdAt,
    },
    {
      id: 'memory-rooftop',
      albumId: 'album-last-summer',
      title: 'The rooftop confession',
      sourceText: 'At two in the morning we climbed the hotel fire escape. Maya said she had accepted a job overseas. Jonah kept photographing the empty street instead of looking at her.',
      occurredOn: '2019-08-18',
      timeLabel: '2:06 AM',
      location: 'Riverside Hotel roof',
      people: ['Maya', 'Jonah'],
      sensoryDetails: ['wet concrete', 'red aircraft lights', 'a camera shutter between sentences'],
      emotionalContext: 'I wanted her to be excited, but the news made the future feel suddenly close.',
      photoReference: 'The photograph Jonah took of the empty street during the conversation.',
      rememberedImage: 'Jonah photographing the empty street instead of looking at Maya.',
      factualAnchors: ['Maya had accepted a job overseas', 'Jonah kept taking photographs'],
      emotionalBeat: 'revelation',
      emotionalIntensity: 5,
      turningPoint: true,
      position: 1,
      createdAt,
      updatedAt: createdAt,
    },
    {
      id: 'memory-dawn',
      albumId: 'album-last-summer',
      title: 'Breakfast at dawn',
      sourceText: 'We ate fries at the twenty-four-hour diner and talked only about old movies. When the first bus arrived, each of us took a different seat although the whole bus was empty.',
      occurredOn: '2019-08-18',
      timeLabel: '5:31 AM',
      location: 'Orchid Diner',
      people: ['Maya', 'Jonah'],
      sensoryDetails: ['cold coffee', 'pink sunrise on chrome', 'salt on the table'],
      emotionalContext: 'Exhausted and careful, as if saying the wrong thing would make the night end faster.',
      photoReference: null,
      rememberedImage: 'The three of us sitting apart on an otherwise empty bus.',
      factualAnchors: ['We talked only about old movies', 'Each of us took a different seat'],
      emotionalBeat: 'aftermath',
      emotionalIntensity: 4,
      turningPoint: false,
      position: 2,
      createdAt,
      updatedAt: createdAt,
    },
  ],
  directorNotes: [
    {
      id: 'note-silence',
      type: 'missing_scene',
      question: 'What happened in the silence between leaving the roof and entering the diner?',
      whyItMatters: 'That unseen walk may contain the choice everyone avoids naming.',
      relatedMemoryIds: ['memory-rooftop', 'memory-dawn'],
      approach: 'transition',
      observation: 'The album cuts from the rooftop confession directly to the diner.',
      priority: 1,
      status: 'open',
      response: null,
      createdAt,
      updatedAt: createdAt,
    },
    {
      id: 'note-photo',
      type: 'payoff',
      question: 'Did Jonah ever show anyone the photograph he took during Maya’s confession?',
      whyItMatters: 'The camera can become a visual promise that pays off later in the series.',
      relatedMemoryIds: ['memory-rooftop'],
      approach: 'image',
      observation: 'The camera shutter is the clearest repeated behavior in the rooftop memory.',
      priority: 2,
      status: 'open',
      response: null,
      createdAt,
      updatedAt: createdAt,
    },
  ],
  analysis: {
    basedOnRevision: 3,
    thesis: 'A friendship can end long before anyone leaves; the final night is when the characters finally see the distance already between them.',
    causalSpine: [
      'Missing the last train traps the friends inside one unscheduled night.',
      'The delay gives Maya no excuse to postpone revealing her departure.',
      'Jonah turns the revelation into an image because he cannot answer it.',
      'At dawn, physical distance quietly replaces the intimacy they refuse to discuss.',
    ],
    emotionalArc: {
      openingState: 'Playful blame conceals the fear that their shared rhythm is breaking.',
      pressure: 'The city empties as the truth becomes impossible to outrun.',
      turningPoint: 'Maya names the future while Jonah hides behind the camera.',
      emergingPayoff: 'The empty bus makes their separation visible before it becomes official.',
    },
    motifs: ['departures', 'reflections in glass', 'photographs taken instead of answers', 'empty seats'],
    cinematicAnchors: [
      {
        anchor: 'Reflections and empty seats',
        evidence: 'The first memory lingers on three reflections; the last lingers on three separate seats.',
        memoryIds: ['memory-platform', 'memory-dawn'],
      },
      {
        anchor: 'The camera shutter',
        evidence: 'Jonah photographs the street during Maya’s announcement instead of looking at her.',
        memoryIds: ['memory-rooftop'],
      },
    ],
    narrativeGaps: [
      {
        description: 'The walk from the rooftop to the diner is absent.',
        betweenMemoryIds: ['memory-rooftop', 'memory-dawn'],
        whyItMatters: 'The missing transition may contain the first visible consequence of Maya’s announcement.',
      },
    ],
    characterThreads: [
      { name: 'Maya', dramaticRole: 'the first to choose a future', evolution: 'from apology to ownership', memoryIds: ['memory-platform', 'memory-rooftop', 'memory-dawn'] },
      { name: 'Jonah', dramaticRole: 'the witness who substitutes images for speech', evolution: 'from observer to keeper of a consequential image', memoryIds: ['memory-rooftop', 'memory-dawn'] },
    ],
    directorStatement: 'Play the night as a comedy whose negative space is a breakup. The audience should feel the loss one beat before the characters permit themselves to.',
    memoryLights: [
      { memoryId: 'memory-platform', light: 'silver', subtitle: 'Three reflections in dark windows' },
      { memoryId: 'memory-rooftop', light: 'dusk', subtitle: 'A shutter clicking over the street' },
      { memoryId: 'memory-dawn', light: 'dawn', subtitle: 'Three seats apart on the bus' },
    ],
  },
  screenplay: {
    id: 'screenplay-last-summer-r3',
    albumId: 'album-last-summer',
    albumRevision: 3,
    title: 'THE SUMMER WE MISSED THE TRAIN',
    episodeTitle: 'Pilot — Last Service',
    logline: 'A missed train gives three lifelong friends one final night to avoid the truth that their lives have already begun to separate.',
    seriesPromise: 'Each episode revisits a remembered night from a different point of view, revealing that the group’s shared history was never shared in quite the same way.',
    directorIntent: 'Let the pilot begin as an accident and end as an unspoken choice.',
    createdAt,
    scenes: [
      {
        id: 'scene-platform',
        sequence: 1,
        title: 'Last service',
        slugline: 'INT. CENTRAL STATION — NIGHT',
        sourceMemoryIds: ['memory-platform'],
        emotionalTurn: 'Irritation becomes the first glimpse of real separation.',
        visualMotif: 'Their reflections remain together after the train has gone.',
        groundedDetails: ['The last train pulled away', 'Three reflections shook in the dark glass', 'Nobody admitted fault'],
        illustrationPrompt: 'Cinematic empty railway platform at midnight, three young adults reflected in black train windows, rain and fluorescent light, restrained violet and amber palette.',
        lines: [
          { type: 'action', text: 'The last train slides away without urgency. Three reflections tremble across its black windows.', provenance: 'remembered' },
          { type: 'dialogue', character: 'JONAH', parenthetical: null, text: 'Technically, we made it to the train.', provenance: 'imagined' },
          { type: 'dialogue', character: 'MAYA', parenthetical: 'watching it leave', text: 'That is not what making it means.', provenance: 'imagined' },
          { type: 'action', text: 'The departure board erases their destination. For a second, it shows only blank amber squares.', provenance: 'imagined' },
          { type: 'dialogue', character: 'YOU', parenthetical: null, text: 'We have the whole night.', provenance: 'imagined' },
          { type: 'action', text: 'Maya looks at both of them. The sentence lands like a threat disguised as a gift.', provenance: 'imagined' },
        ],
      },
      {
        id: 'scene-rooftop',
        sequence: 2,
        title: 'The photograph',
        slugline: 'EXT. RIVERSIDE HOTEL ROOF — PRE-DAWN',
        sourceMemoryIds: ['memory-rooftop', 'memory-dawn'],
        emotionalTurn: 'A future is announced; no one volunteers to follow.',
        visualMotif: 'A camera flash briefly makes the empty city look occupied.',
        groundedDetails: ['Maya accepted a job overseas', 'Jonah photographed the empty street', 'The first bus was empty'],
        illustrationPrompt: 'Rain-dark hotel rooftop before dawn, three friends separated by negative space, camera flash, distant red aircraft lights, cinematic realism.',
        lines: [
          { type: 'action', text: 'Maya stands at the roof’s edge. Jonah raises his camera toward the empty avenue below.', provenance: 'remembered' },
          { type: 'dialogue', character: 'MAYA', parenthetical: null, text: 'I said yes to London.', provenance: 'imagined' },
          { type: 'action', text: 'The shutter clicks. Nobody moves.', provenance: 'imagined' },
          { type: 'dialogue', character: 'YOU', parenthetical: null, text: 'When were you going to tell us?', provenance: 'imagined' },
          { type: 'dialogue', character: 'MAYA', parenthetical: 'quietly', text: 'I just did.', provenance: 'imagined' },
          { type: 'action', text: 'Far below, the first bus of morning turns the corner. Every window is empty.', provenance: 'imagined' },
          { type: 'transition', text: 'CUT TO: THE SAME THREE FRIENDS — SEATED APART.' },
        ],
      },
    ],
  },
  notebooks: [
    {
      memoryId: 'memory-rooftop',
      revision: 1,
      title: 'The Photograph Instead of Her Face',
      people: ['Maya', 'Jonah'],
      moments: [
        {
          id: 'moment-climb',
          lines: [
            { id: 'line-climb', text: 'Two in the morning. You climb the hotel fire escape, the concrete still wet.', certainty: 'remembered' },
            { id: 'line-lights', text: 'Red aircraft lights blink somewhere above the roof.', certainty: 'remembered' },
            { id: 'line-breath', text: 'Everyone is a little out of breath, nobody says so.', certainty: 'imagined' },
          ],
        },
        {
          id: 'moment-news',
          lines: [
            { id: 'line-news', text: 'Maya says she has accepted a job overseas.', certainty: 'remembered' },
            { id: 'line-shutter', text: 'Jonah keeps photographing the empty street instead of looking at her. A shutter between sentences.', certainty: 'remembered' },
            { id: 'line-wanted', text: 'You want her to be excited. The future feels suddenly close.', certainty: 'remembered' },
          ],
        },
      ],
      story: {
        notebookRevision: 1,
        title: 'The Photograph Instead of Her Face',
        paragraphs: [
          'It is two in the morning and you are climbing a hotel fire escape. The concrete is wet under your hands. Somewhere above the roof, red aircraft lights blink on and off, patient as a pulse.',
          'Maya says it plainly: she has accepted a job overseas. Beside her, Jonah lifts his camera toward the empty street. Click. Then a sentence. Then click again.',
          'You want her to be excited. You want to be excited for her. But the future has stepped onto the roof with you, close enough to touch, and nobody is looking at it except the camera.',
        ],
        createdAt,
      },
      createdAt,
      updatedAt: createdAt,
    },
  ],
  directorPrivate: [
    { memoryId: 'memory-rooftop', subtext: 'Being left, and choosing not to watch it happen.', lingerOn: 'the camera shutter', updatedAt: createdAt },
  ],
});

const MEMORY_LIGHTS = memoryLightSchema.options;
const SUBTITLE_WORDS = 7;

function shortPhrase(text: string): string {
  const words = text.replace(/[.!?…]+$/u, '').trim().split(/\s+/u);
  return words.length > SUBTITLE_WORDS ? `${words.slice(0, SUBTITLE_WORDS).join(' ')}…` : words.join(' ');
}

/**
 * A memory's light and subtitle before the director has read it (or in demo mode): a light picked steadily from its
 * id, and a subtitle from the details the person supplied, never an interpretation.
 */
export function fallbackMemoryLighting(
  memory: Pick<AlbumMemory, 'id' | 'rememberedImage' | 'sensoryDetails' | 'location' | 'timeLabel'>,
): MemoryLighting {
  const hash = [...memory.id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
  const detail = memory.sensoryDetails[0] ?? memory.rememberedImage ?? memory.location ?? memory.timeLabel ?? '';
  return { memoryId: memory.id, light: MEMORY_LIGHTS[hash % MEMORY_LIGHTS.length]!, subtitle: detail ? shortPhrase(detail) : '' };
}

/** The director's lighting for a memory, or the fallback when the reading predates it. */
export function memoryLightingFor(album: Pick<MemoryAlbum, 'analysis'>, memory: AlbumMemory): MemoryLighting {
  return album.analysis?.memoryLights.find((lighting) => lighting.memoryId === memory.id) ?? fallbackMemoryLighting(memory);
}

/**
 * A question the director asked about how the album's memories connect ("Between the memories"), as opposed to one
 * asked in a single memory's remembering session (`memoryId` set) or a correction stored as an answer.
 */
/**
 * Corrections and confirmations made in a notebook or the screenplay are stored as answers, but the line they changed
 * is kept exactly as reviewed, so rewording the stored answer would never reach it. They are changed where they were made.
 */
export function isEditableAnswer(note: Pick<DirectorNote, 'approach'>): boolean {
  return note.approach !== 'correction' && note.approach !== 'confirmation' && note.approach !== 'not_quite';
}

export function isAlbumQuestion(note: Pick<DirectorNote, 'memoryId' | 'approach'>): boolean {
  return note.memoryId === null && note.approach !== 'correction' && note.approach !== 'confirmation' && note.approach !== 'not_quite';
}
