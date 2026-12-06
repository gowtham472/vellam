import type { Catchment, Point } from './types.ts';

/**
 * The land that drains towards a place, traced from ground heights.
 *
 * Heights are sampled on a square grid centred on the place, and each sample drains to its
 * steepest lower neighbour (the D8 method). Every sample whose path runs into the block of
 * nine samples around the place counts towards its catchment.
 *
 * Hollows are filled to their spill height first (priority-flood with a millimetre
 * gradient, Barnes, Lehman and Mulla 2014), and water is routed over the filled surface. A
 * shallow hollow is noise in the elevation model, which includes rooftops, so water crosses
 * it. A deep hollow is a real depression: water stops there, since that is where floods
 * collect.
 *
 * The block, not the single centre sample, is the target because the samples are 300 m
 * apart on an elevation model of the surface, rooftops included: one sample can be a roof
 * that water runs off, while the streets around it collect.
 */

export const CATCHMENT_SAMPLES = 21;
export const CATCHMENT_SPACING_METRES = 300;

/**
 * Upstream land that counts as a factor. The block itself is 0.81 km², so this asks for
 * about as much land again draining into it. Traced over Chennai's 65 localities, 1.5 km² is
 * reached by 21, among them Velachery, Manali, and Perumbakkam and Thoraipakkam on the edge
 * of the Pallikaranai marsh; 2 km² was reached by only 10 and left out Velachery, one of the
 * most flooded parts of the city. Like every threshold in the rules it is a judgement,
 * named so it can be changed and the backtest rerun.
 */
export const UPSTREAM_KM2 = 1.5;

/** A hollow no deeper than this is treated as noise and crossed; a deeper one holds water. */
export const NOISE_HOLLOW_METRES = 3;

const METRES_PER_DEGREE = 111_320;
const FILL_STEP_METRES = 0.001;

/** The sample points, row by row from the north-west corner. */
export function catchmentGrid(centre: Point, samples = CATCHMENT_SAMPLES, spacingMetres = CATCHMENT_SPACING_METRES): Point[] {
  const half = (samples - 1) / 2;
  const latStep = spacingMetres / METRES_PER_DEGREE;
  const lonStep = spacingMetres / (METRES_PER_DEGREE * Math.cos(centre.lat * (Math.PI / 180)));
  const points: Point[] = [];
  for (let row = 0; row < samples; row += 1) {
    for (let col = 0; col < samples; col += 1) {
      points.push({ lat: centre.lat + (half - row) * latStep, lon: centre.lon + (col - half) * lonStep });
    }
  }
  return points;
}

const NEIGHBOURS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

/** A binary min-heap of cell indices ordered by height. */
class HeightQueue {
  private readonly items: { cell: number; height: number }[] = [];

  get size(): number {
    return this.items.length;
  }

  push(cell: number, height: number): void {
    const items = this.items;
    items.push({ cell, height });
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((items[parent]?.height ?? 0) <= height) break;
      [items[i], items[parent]] = [items[parent] as { cell: number; height: number }, items[i] as { cell: number; height: number }];
      i = parent;
    }
  }

  pop(): number {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (top === undefined || last === undefined) throw new Error('The queue is empty');
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let smallest = i;
        if ((items[left]?.height ?? Infinity) < (items[smallest]?.height ?? Infinity)) smallest = left;
        if ((items[right]?.height ?? Infinity) < (items[smallest]?.height ?? Infinity)) smallest = right;
        if (smallest === i) break;
        [items[i], items[smallest]] = [items[smallest] as { cell: number; height: number }, items[i] as { cell: number; height: number }];
        i = smallest;
      }
    }
    return top.cell;
  }
}

/**
 * Fills every hollow to the height at which it would spill, rising by a millimetre per step
 * so that the filled surface still slopes towards its outlet. The grid's edge is the outlet,
 * and so is any cell given in `outlets`.
 */
export function fillHollows(heights: readonly number[], samples: number, outlets: readonly number[] = []): number[] {
  const filled = [...heights];
  const done = new Array<boolean>(heights.length).fill(false);
  const queue = new HeightQueue();
  for (let cell = 0; cell < heights.length; cell += 1) {
    const row = Math.floor(cell / samples);
    const col = cell % samples;
    if (row === 0 || col === 0 || row === samples - 1 || col === samples - 1) {
      done[cell] = true;
      queue.push(cell, filled[cell] ?? 0);
    }
  }
  // Extra outlets: the bottoms of deep hollows, where water is allowed to stop.
  for (const cell of outlets) {
    if (done[cell] === true) continue;
    done[cell] = true;
    queue.push(cell, filled[cell] ?? 0);
  }
  while (queue.size > 0) {
    const cell = queue.pop();
    const row = Math.floor(cell / samples);
    const col = cell % samples;
    for (const [dRow, dCol] of NEIGHBOURS) {
      const r = row + dRow;
      const c = col + dCol;
      if (r < 0 || c < 0 || r >= samples || c >= samples) continue;
      const next = r * samples + c;
      if (done[next] === true) continue;
      done[next] = true;
      filled[next] = Math.max(filled[next] ?? 0, (filled[cell] ?? 0) + FILL_STEP_METRES);
      queue.push(next, filled[next] ?? 0);
    }
  }
  return filled;
}

function steepestLower(surface: readonly number[], cell: number, samples: number): number {
  const row = Math.floor(cell / samples);
  const col = cell % samples;
  const height = surface[cell] ?? 0;
  let best = -1;
  let steepest = 0;
  for (const [dRow, dCol] of NEIGHBOURS) {
    if (row + dRow < 0 || col + dCol < 0 || row + dRow >= samples || col + dCol >= samples) continue;
    const next = (row + dRow) * samples + (col + dCol);
    const slope = (height - (surface[next] ?? height)) / Math.hypot(dRow, dCol);
    if (slope > steepest) {
      steepest = slope;
      best = next;
    }
  }
  return best;
}

/** Below this a cell is not in a hollow: the fill only tilted a flat by the millimetre step. */
const IN_HOLLOW_METRES = 0.01;

/**
 * The bottom cell of every hollow deeper than the noise. A hollow is a connected group of
 * cells the fill raised; it is deep when it was raised by more than NOISE_HOLLOW_METRES.
 */
function deepHollowBottoms(heights: readonly number[], filled: readonly number[], samples: number): number[] {
  const bottoms: number[] = [];
  const seen = new Uint8Array(heights.length);
  const raised = (cell: number) => (filled[cell] ?? 0) - (heights[cell] ?? 0) > IN_HOLLOW_METRES;
  for (let start = 0; start < heights.length; start += 1) {
    if (seen[start] === 1 || !raised(start)) continue;
    let deepest = 0;
    let bottom = start;
    const stack = [start];
    seen[start] = 1;
    while (stack.length > 0) {
      const cell = stack.pop() ?? 0;
      const depth = (filled[cell] ?? 0) - (heights[cell] ?? 0);
      if (depth > deepest) {
        deepest = depth;
        bottom = cell;
      }
      const row = Math.floor(cell / samples);
      const col = cell % samples;
      for (const [dRow, dCol] of NEIGHBOURS) {
        const r = row + dRow;
        const c = col + dCol;
        if (r < 0 || c < 0 || r >= samples || c >= samples) continue;
        const next = r * samples + c;
        if (seen[next] === 1 || !raised(next)) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (deepest > NOISE_HOLLOW_METRES) bottoms.push(bottom);
  }
  return bottoms;
}

/**
 * For each cell, the neighbour it drains to, or -1 where water leaves the grid or stops.
 *
 * Shallow hollows are noise and are filled; deep hollows are real and are kept, by filling a
 * second time with each deep hollow's bottom as an outlet. Every cell is then routed down the
 * steepest slope of that one surface, so every path ends at the grid's edge or at the bottom
 * of a deep hollow, and none can loop.
 *
 * Until 2026-12 a cell in a shallow hollow was sent across on the filled surface while its
 * neighbours followed the real ground, so a pit and the cell beside it could drain into each
 * other forever and the loop was counted as not reaching the place
 * (docs/accuracy/decision-log.md, D-006).
 */
export function drainage(heights: readonly number[], samples: number): number[] {
  const bottoms = deepHollowBottoms(heights, fillHollows(heights, samples), samples);
  const surface = fillHollows(heights, samples, bottoms);
  return heights.map((_, cell) => steepestLower(surface, cell, samples));
}

/** Traces the land that drains into the block of nine samples at the centre of the grid. */
export function traceCatchment(heights: readonly number[], samples = CATCHMENT_SAMPLES, spacingMetres = CATCHMENT_SPACING_METRES): Catchment {
  if (heights.length !== samples * samples) throw new Error(`Expected ${String(samples * samples)} heights, got ${String(heights.length)}`);
  const downstream = drainage(heights, samples);
  const middle = (samples - 1) / 2;
  const target = new Set<number>();
  for (let dRow = -1; dRow <= 1; dRow += 1) {
    for (let dCol = -1; dCol <= 1; dCol += 1) target.add((middle + dRow) * samples + (middle + dCol));
  }
  // Each cell's verdict is remembered, so every path is walked once.
  const reaches = new Array<boolean | undefined>(heights.length);
  const walk = (start: number): boolean => {
    const path: number[] = [];
    let cell = start;
    let result = false;
    for (;;) {
      const known = reaches[cell];
      if (known !== undefined) {
        result = known;
        break;
      }
      if (target.has(cell)) {
        result = true;
        break;
      }
      path.push(cell);
      const next = downstream[cell] ?? -1;
      if (next < 0 || path.length > heights.length) break;
      cell = next;
    }
    for (const visited of path) reaches[visited] = result;
    return result;
  };
  let count = 0;
  for (let cell = 0; cell < heights.length; cell += 1) if (walk(cell)) count += 1;
  const cellKm2 = (spacingMetres / 1000) ** 2;
  return {
    areaKm2: Math.round(count * cellKm2 * 100) / 100,
    extentKm: Math.round(((samples - 1) * spacingMetres) / 100) / 10,
  };
}

/** Rain on a catchment as a volume: one millimetre on one square kilometre is a million litres. */
export function millionLitres(areaKm2: number, rainMm: number): number {
  return Math.round(areaKm2 * rainMm);
}
