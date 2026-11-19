import { screenplayLineSchema } from '@elsewhere/contracts';
import { z } from 'zod';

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
      approach: z.enum(['image', 'transition', 'sensory_detail', 'behavior', 'silence', 'direct_emotion']),
      observation: z.string(),
      priority: z.number().int().min(1).max(5),
    }),
  ).length(1),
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
      lines: z.array(screenplayLineSchema).min(5).max(40),
    }),
  ).min(2).max(6),
});
