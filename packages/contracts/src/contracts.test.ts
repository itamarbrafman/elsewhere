import { describe, expect, it } from 'vitest';
import {
  albumScreenplaySchema,
  demoAlbum,
  isStoryStale,
  memoryAlbumSchema,
  memoryNotebookSchema,
  notebookLineSchema,
} from './index.js';

describe('narrative studio contracts', () => {
  it('keeps the sample album valid and chronological', () => {
    const album = memoryAlbumSchema.parse(demoAlbum);
    expect(album.memories.map((memory) => memory.position)).toEqual([0, 1, 2]);
    expect(album.analysis?.basedOnRevision).toBe(album.revision);
    expect(album.analysis?.cinematicAnchors.length).toBeGreaterThan(0);
    expect(album.memories[0]?.factualAnchors.length).toBeGreaterThan(0);
    expect(album.memories[0]?.emotionalContext).toBeTruthy();
    expect(album.memories[1]?.photoReference).toBeTruthy();
  });

  it('ties every screenplay to the album revision that inspired it', () => {
    expect(albumScreenplaySchema.parse(demoAlbum.screenplay).albumRevision).toBe(demoAlbum.revision);
    expect(albumScreenplaySchema.parse(demoAlbum.screenplay).scenes[0]?.groundedDetails.length).toBeGreaterThan(0);
  });

  it('keeps the seeded notebook valid and its story current', () => {
    const notebook = memoryNotebookSchema.parse(demoAlbum.notebooks[0]);
    expect(demoAlbum.memories.some((memory) => memory.id === notebook.memoryId)).toBe(true);
    expect(notebook.moments.flatMap((moment) => moment.lines).length).toBeGreaterThan(0);
    expect(isStoryStale(notebook)).toBe(false);
    expect(isStoryStale({ ...notebook, revision: notebook.revision + 1 })).toBe(true);
  });

  it('accepts only the three certainties and defaults a line to unreviewed and unquoted', () => {
    const line = notebookLineSchema.parse({ id: 'l', text: 'Maybe it was raining.', certainty: 'hazy' });
    expect(line).toMatchObject({ elicited: false, review: null, spoken: null });
    expect(notebookLineSchema.safeParse({ id: 'l', text: 'x', certainty: 'kept' }).success).toBe(false);
    expect(notebookLineSchema.safeParse({ id: 'l', text: '', certainty: 'remembered' }).success).toBe(false);
  });

  it('reads albums saved before notebooks existed', () => {
    const { notebooks: _notebooks, directorPrivate: _private, ...legacy } = demoAlbum;
    const album = memoryAlbumSchema.parse(legacy);
    expect(album.notebooks).toEqual([]);
    expect(album.directorPrivate).toEqual([]);
  });
});
