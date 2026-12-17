import { describe, expect, it } from 'vitest';
import { MemoryDraftService } from './memory-draft-service.js';

describe('MemoryDraftService titles', () => {
  it('gives every draft a title the memory schema accepts', async () => {
    const link = `https://example.com/${'a'.repeat(200)}`;
    const { drafts } = await new MemoryDraftService().draft(`${link} is where the photos were.\n\n!!!\n\nWe drove to the coast.`);
    expect(drafts.map((draft) => draft.title.length).every((length) => length >= 2 && length <= 140)).toBe(true);
    expect(drafts[1]!.title).toBe('A memory');
    expect(drafts[2]!.title).toBe('We drove to the coast');
  });
});
