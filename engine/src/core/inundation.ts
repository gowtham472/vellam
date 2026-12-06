/**
 * Where standing water can reach, on a grid of ground heights.
 *
 * Painting every cell below a water level blue (a "bathtub") floods sealed hollows that no
 * water can get into, and so shows streets under water that stay dry. Water spreads from
 * water: a cell floods at a level only if a path of cells all at or below that level joins
 * it to a source (a river, lake, canal or the sea).
 *
 * `reachLevels` finds, for every cell, the lowest level at which that happens: the height of
 * the highest point on the best path from any source, a minimax path. It is the
 * priority-flood algorithm (Barnes, Lehman and Mulla, 2014, "Priority-flood: an optimal
 * depression-filling and watershed-labeling algorithm", Computers & Geosciences 62),
 * run outward from the water instead of inward from the edge: each cell is settled once, in
 * order of level, with a binary heap, so the whole grid costs O(n log n). A level slider is
 * then only a comparison per cell.
 */

/** A binary min-heap of cells ordered by level. */
class LevelQueue {
  private cells = new Int32Array(1024);
  private levels = new Float32Array(1024);
  private count = 0;

  get size(): number {
    return this.count;
  }

  push(cell: number, level: number): void {
    if (this.count === this.cells.length) {
      const cells = new Int32Array(this.cells.length * 2);
      cells.set(this.cells);
      this.cells = cells;
      const levels = new Float32Array(this.levels.length * 2);
      levels.set(this.levels);
      this.levels = levels;
    }
    let i = this.count;
    this.count += 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((this.levels[parent] ?? 0) <= level) break;
      this.cells[i] = this.cells[parent] ?? 0;
      this.levels[i] = this.levels[parent] ?? 0;
      i = parent;
    }
    this.cells[i] = cell;
    this.levels[i] = level;
  }

  /** Removes the lowest cell; its level is read first with `peekLevel`. */
  pop(): number {
    const top = this.cells[0] ?? 0;
    this.count -= 1;
    const lastCell = this.cells[this.count] ?? 0;
    const lastLevel = this.levels[this.count] ?? 0;
    let i = 0;
    for (;;) {
      const left = 2 * i + 1;
      if (left >= this.count) break;
      const right = left + 1;
      const child = right < this.count && (this.levels[right] ?? 0) < (this.levels[left] ?? 0) ? right : left;
      if ((this.levels[child] ?? 0) >= lastLevel) break;
      this.cells[i] = this.cells[child] ?? 0;
      this.levels[i] = this.levels[child] ?? 0;
      i = child;
    }
    this.cells[i] = lastCell;
    this.levels[i] = lastLevel;
    return top;
  }

  peekLevel(): number {
    return this.levels[0] ?? 0;
  }
}

/**
 * The lowest water level, in the units of `heights`, at which each cell is joined to a source
 * by water. Cells that no source can reach are `Infinity`. `sources` marks source cells with 1.
 * Water moves between the four cells sharing an edge: diagonal leaks through the corner where
 * two buildings meet would flood streets that are shut off.
 */
export function reachLevels(heights: ArrayLike<number>, width: number, height: number, sources: ArrayLike<number>): Float32Array {
  const total = width * height;
  if (heights.length !== total || sources.length !== total) throw new Error(`Expected ${String(total)} cells`);
  const reach = new Float32Array(total).fill(Number.POSITIVE_INFINITY);
  const settled = new Uint8Array(total);
  const queue = new LevelQueue();
  for (let cell = 0; cell < total; cell += 1) {
    if (sources[cell] === 1) {
      reach[cell] = heights[cell] ?? 0;
      queue.push(cell, reach[cell] ?? 0);
    }
  }
  while (queue.size > 0) {
    const level = queue.peekLevel();
    const cell = queue.pop();
    if (settled[cell] === 1) continue;
    settled[cell] = 1;
    const x = cell % width;
    const y = (cell - x) / width;
    const visit = (next: number) => {
      if (settled[next] === 1) return;
      const nextLevel = Math.max(level, heights[next] ?? 0);
      if (nextLevel < (reach[next] ?? Number.POSITIVE_INFINITY)) {
        reach[next] = nextLevel;
        queue.push(next, nextLevel);
      }
    };
    if (x > 0) visit(cell - 1);
    if (x < width - 1) visit(cell + 1);
    if (y > 0) visit(cell - width);
    if (y < height - 1) visit(cell + width);
  }
  return reach;
}

/** The share of cells under water at `level`, given their reach levels. */
export function shareFlooded(reach: ArrayLike<number>, level: number): number {
  let flooded = 0;
  for (let i = 0; i < reach.length; i += 1) if ((reach[i] ?? Number.POSITIVE_INFINITY) <= level) flooded += 1;
  return reach.length === 0 ? 0 : flooded / reach.length;
}
