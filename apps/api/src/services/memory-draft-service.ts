import { addMemoryInputSchema, type AddMemoryInput, type MemoryDrafts } from '@elsewhere/contracts';
import { runStructuredAgent } from '../agents/run-structured-agent.js';
import { memorySplitterAgent } from '../agents/story-agents.js';
import { isAiEnabled } from '../config/env.js';

function normalize(text: string): string {
  return text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
}

const UNTITLED = 'A memory';

/** A title the memory schema accepts (2 to 140 characters), whatever the model or the person's first words gave. */
function usableTitle(title: string): string {
  const clipped = title.trim().slice(0, 140).trim();
  return clipped.length >= 2 ? clipped : UNTITLED;
}

function titleFrom(text: string): string {
  const words = text.trim().split(/\s+/);
  const title = words.slice(0, 5).join(' ').replace(/[.,;:!?]+$/, '');
  return usableTitle(words.length > 5 ? `${title.slice(0, 138)}…` : title);
}

function clip(values: string[], max: number, length: number): string[] {
  return values.map((value) => value.trim().slice(0, length)).filter(Boolean).slice(0, max);
}

/** Splits a free-form account (typed or dictated) into memory drafts the user reviews before anything is saved. */
export class MemoryDraftService {
  async draft(text: string): Promise<MemoryDrafts> {
    if (isAiEnabled) {
      const result = await runStructuredAgent(memorySplitterAgent, JSON.stringify({ account: text }), { maxTurns: 2 });
      const account = normalize(text);
      // Drafts must be the user's own words. If the model rewrote them, fall back to splitting by paragraph.
      const faithful = result.memories.filter((memory) => {
        const excerpt = normalize(memory.excerpt);
        return excerpt.length >= 3 && account.includes(excerpt);
      });
      if (faithful.length) {
        return {
          drafts: faithful.map((memory) =>
            addMemoryInputSchema.parse({
              title: memory.title.trim().length >= 2 ? usableTitle(memory.title) : titleFrom(memory.excerpt),
              sourceText: memory.excerpt.trim().slice(0, 8_000),
              occurredOn: memory.occurredOn?.trim() || null,
              timeLabel: memory.timeLabel?.trim().slice(0, 100) || null,
              location: memory.location?.trim().slice(0, 160) || null,
              people: clip(memory.people, 12, 100),
              sensoryDetails: clip(memory.sensoryDetails, 12, 180),
            }),
          ),
        };
      }
    }
    return { drafts: this.#byParagraph(text) };
  }

  #byParagraph(text: string): AddMemoryInput[] {
    const paragraphs = text
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter((paragraph) => paragraph.length >= 3)
      .slice(0, 30);
    return paragraphs.map((paragraph) => addMemoryInputSchema.parse({ title: titleFrom(paragraph), sourceText: paragraph.slice(0, 8_000) }));
  }
}
