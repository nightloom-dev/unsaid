import { describe, expect, it } from 'vitest';
import type { GalleryTile } from '@unsaid/api';
import { loadGalleryIndex } from './steps.ts';

const tile: GalleryTile = {
  slug: 'csv-split',
  ref: { owner: 'WxboySuper', repo: 'Graphical-Forecast-Creator', number: 930 },
  title: 'Regex CSV split optimization',
  author: 'someone',
  fn: 'splitCsvLine',
  verdict: { changes: 1, described: 0, unsaid: 1 },
};

/** A fetch that answers every request with this body and status, and notes the paths. */
const answering = (body: string, status = 200, asked: string[] = []): typeof fetch =>
  async (input) => {
    asked.push(String(input));
    return new Response(body, { status });
  };

describe('gallery index', () => {
  it('reads the tiles of /gallery/_index.json in order', async () => {
    const asked: string[] = [];
    const second = { ...tile, slug: 'brightness', ref: { owner: 'cross-org', repo: 'image', number: 74 } };
    expect(await loadGalleryIndex(answering(JSON.stringify([tile, second]), 200, asked))).toEqual([tile, second]);
    expect(asked).toEqual(['/gallery/_index.json']);
  });

  it('is empty without the file: a 404, the dev server HTML page, or no network', async () => {
    expect(await loadGalleryIndex(answering('Not found', 404))).toEqual([]);
    expect(await loadGalleryIndex(answering('<!doctype html><html></html>'))).toEqual([]);
    expect(await loadGalleryIndex(() => Promise.reject(new TypeError('offline')))).toEqual([]);
  });

  it('refuses a tile that is not one: a bad slug, a made-up count', async () => {
    await expect(loadGalleryIndex(answering(JSON.stringify([{ ...tile, slug: '_index' }])))).rejects.toThrow();
    await expect(loadGalleryIndex(answering(JSON.stringify([{ ...tile, verdict: { changes: -1, described: 0, unsaid: 0 } }])))).rejects.toThrow();
  });
});
