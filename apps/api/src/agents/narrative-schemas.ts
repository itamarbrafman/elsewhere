import { z } from 'zod';
import { memoryLightSchema } from '@elsewhere/contracts';

const generatedProvenanceSchema = z.enum(['remembered', 'imagined']);

const generatedLineSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('action'), text: z.string(), provenance: generatedProvenanceSchema }),
  z.object({
    type: z.literal('dialogue'),
    character: z.string(),
    parenthetical: z.string().nullable(),
    text: z.string(),
    provenance: generatedProvenanceSchema,
  }),
  z.object({ type: z.literal('transition'), text: z.string() }),
]);

export const directorOutputSchema = z.object({
  analysis: z.object({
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
    ).max(6),
    narrativeGaps: z.array(
      z.object({
        description: z.string(),
        betweenMemoryIds: z.array(z.string()).max(2),
        whyItMatters: z.string(),
      }),
    ).max(6),
    characterThreads: z.array(
      z.object({
        name: z.string(),
        dramaticRole: z.string(),
        evolution: z.string(),
        memoryIds: z.array(z.string()),
      }),
    ),
    directorStatement: z.string(),
    memoryLights: z.array(
      z.object({
        memoryId: z.string(),
        light: memoryLightSchema,
        subtitle: z.string(),
      }),
    ).max(30),
  }),
  notes: z.array(
    z.object({
      type: z.enum(['missing_scene', 'emotional_beat', 'context', 'causality', 'character', 'payoff']),
      question: z.string(),
      whyItMatters: z.string(),
      relatedMemoryIds: z.array(z.string()),
      approach: z.enum(['image', 'transition', 'sensory_detail', 'behavior', 'silence', 'direct_emotion', 'expand', 'photo']),
      observation: z.string(),
      priority: z.number().int().min(1).max(5),
    }),
  ).min(1).max(3),
});

export const memorySplitOutputSchema = z.object({
  memories: z.array(
    z.object({
      title: z.string(),
      excerpt: z.string(),
      occurredOn: z.string().nullable(),
      timeLabel: z.string().nullable(),
      location: z.string().nullable(),
      people: z.array(z.string()),
      sensoryDetails: z.array(z.string()),
    }),
  ).min(1).max(30),
});

export const sessionApproachSchema = z.enum([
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
]);

export const memoryDirectorOutputSchema = z.object({
  subtext: z.string().min(3).max(300),
  lingerOn: z.string().max(200).nullable(),
  approach: sessionApproachSchema,
  question: z.string().min(5).max(200),
});

const generatedCertaintySchema = z.enum(['remembered', 'hazy', 'imagined']);

export const notebookOutputSchema = z.object({
  title: z.string().min(2).max(80),
  people: z.array(z.string()).max(20),
  moments: z
    .array(
      z.object({
        lines: z
          .array(
            z.object({
              text: z.string().min(1),
              certainty: generatedCertaintySchema,
              spoken: z.object({ speaker: z.string(), words: z.string() }).nullable(),
            }),
          )
          .min(1)
          .max(8),
      }),
    )
    .min(1)
    .max(8),
});

export const storyOutputSchema = z.object({
  title: z.string().min(2).max(80),
  paragraphs: z.array(z.string().min(1)).min(2).max(8),
});

export const screenplayOutlineOutputSchema = z.object({
  title: z.string(),
  episodeTitle: z.string(),
  logline: z.string(),
  seriesPromise: z.string(),
  scenes: z
    .array(
      z.object({
        title: z.string(),
        slugline: z.string(),
        sourceMemoryIds: z.array(z.string()).min(1),
        beats: z.array(z.object({ moment: z.string(), people: z.array(z.string()) })).min(1).max(8),
      }),
    )
    .min(2)
    .max(6),
});

const speaks = (lines: Array<{ type: string; character?: string }>, person: string) => {
  const first = person.trim().split(/\s+/)[0]!.toUpperCase();
  return lines.some((line) => line.type === 'dialogue' && (line.character ?? '').toUpperCase().split(/\s+/).includes(first));
};

/** Built per scene so the schema can reject a scene in which someone named on its memories never speaks. */
export function screenplaySceneOutputSchemaFor(requiredSpeakers: string[]) {
  return z.object({
    emotionalTurn: z.string(),
    visualMotif: z.string(),
    illustrationPrompt: z.string(),
    lines: z
      .array(generatedLineSchema)
      .min(4)
      .max(40)
      .refine((lines) => lines.filter((line) => line.type === 'dialogue').length >= 3, 'Every scene needs at least three dialogue lines.')
      .superRefine((lines, context) => {
        for (const person of requiredSpeakers) {
          if (!speaks(lines, person)) context.addIssue({ code: 'custom', message: `${person} is named in this memory and needs at least one dialogue line.` });
        }
      }),
  });
}
