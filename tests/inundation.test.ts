import { describe, expect, it } from 'vitest';
import { reachLevels, shareFlooded } from '../engine/src/core/inundation.ts';

// 5 by 5 heights. A river runs down the left column at 0 m. A sealed hollow at 1 m sits in the
// middle, ringed by ground at 5 m; the right column is 2 m, joined to the river along the top row at 2 m.
const W = 5;
const heights = [
  0, 2, 2, 2, 2,
  0, 5, 5, 5, 2,
  0, 5, 1, 5, 2,
  0, 5, 5, 5, 2,
  0, 9, 9, 9, 2,
];
const river = heights.map((_, i) => (i % W === 0 ? 1 : 0));

describe('where water can reach', () => {
  const reach = reachLevels(heights, W, 5, river);

  it('starts at the water itself', () => {
    expect(reach[0]).toBe(0);
    expect(reach[10]).toBe(0);
  });

  it('reaches ground joined to the water by lower ground at that ground height', () => {
    expect(reach[4]).toBe(2);
    expect(reach[24]).toBe(2);
  });

  it('does not flood a sealed hollow until water tops its rim', () => {
    // A bathtub would call the 1 m hollow flooded at any level from 1 m.
    expect(reach[12]).toBe(5);
  });

  it('measures the share flooded at a level', () => {
    expect(shareFlooded(reach, 0)).toBeCloseTo(5 / 25);
    expect(shareFlooded(reach, 2)).toBeCloseTo(13 / 25);
  });

  it('leaves cells no source can reach dry at every level', () => {
    const none = reachLevels([1, 1, 1, 1], 2, 2, [0, 0, 0, 0]);
    expect([...none].every((value) => value === Number.POSITIVE_INFINITY)).toBe(true);
  });

  it('handles a city-sized grid quickly', () => {
    const size = 768;
    const grid = Array.from({ length: size * size }, (_, i) => ((i * 2654435761) % 1000) / 100);
    const sources = grid.map((_, i) => (i < size ? 1 : 0));
    const started = performance.now();
    reachLevels(grid, size, size, sources);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe('D8 drainage never loops', () => {
  it('ends every path at the edge or a deep hollow on rough random terrain', async () => {
    const { drainage } = await import('../engine/src/core/catchment.ts');
    let seed = 7;
    const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let trial = 0; trial < 40; trial += 1) {
      const samples = 21;
      // Gentle slope plus rooftop-like noise of up to 4 m, the case that used to loop.
      const heights = Array.from({ length: samples * samples }, (_, i) => (i % samples) * 0.2 + random() * 4);
      const downstream = drainage(heights, samples);
      for (let start = 0; start < heights.length; start += 1) {
        const visited = new Set<number>();
        let cell = start;
        while (cell >= 0) {
          expect(visited.has(cell)).toBe(false);
          visited.add(cell);
          cell = downstream[cell] ?? -1;
        }
      }
    }
  });
});
