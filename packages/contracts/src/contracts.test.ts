import { describe, expect, it } from 'vitest';
import { albumScreenplaySchema, demoAlbum, memoryAlbumSchema } from './index.js';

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
});
