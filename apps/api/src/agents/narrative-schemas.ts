import { z } from 'zod';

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

export const albumScreenplayOutputSchema = z.object({
  title: z.string(),
  episodeTitle: z.string(),
  logline: z.string(),
  seriesPromise: z.string(),
  scenes: z.array(
    z.object({
      title: z.string(),
      slugline: z.string(),
      sourceMemoryIds: z.array(z.string()),
      emotionalTurn: z.string(),
      visualMotif: z.string(),
      groundedDetails: z.array(z.string()).min(1).max(10),
      illustrationPrompt: z.string(),
      lines: z
        .array(generatedLineSchema)
        .min(6)
        .max(40)
        .refine((lines) => lines.filter((line) => line.type === 'dialogue').length >= 3, 'Every scene needs at least three dialogue lines.'),
    }),
  ).min(2).max(6),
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
