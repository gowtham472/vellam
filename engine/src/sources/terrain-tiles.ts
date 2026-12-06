import { inflateSync } from 'node:zlib';
import { CATCHMENT_SPACING_METRES, catchmentGrid, traceCatchment } from '../core/catchment.ts';
import type { Catchment, Point } from '../core/types.ts';

/**
 * Ground heights from Terrain Tiles on the Registry of Open Data on AWS
 * (https://registry.opendata.aws/terrain-tiles/), the same tiles the 3D street view draws.
 * Each tile is a PNG whose colours encode height ("terrarium" encoding). They are served
 * from S3 with no key and no rate limit, which a grid of hundreds of samples per place needs.
 */

const TILE_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
/** Zoom 12: about 38 m per pixel in south India, finer than the 300 m sample spacing. */
const ZOOM = 12;
const TILE_SIZE = 256;

interface Raster {
  readonly width: number;
  readonly height: number;
  /** Red, green and blue for each pixel, row by row. */
  readonly rgb: Uint8Array;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/**
 * A minimal PNG reader for the tiles: 8-bit truecolour, truecolour with alpha, or palette,
 * not interlaced. That covers what the tile set serves; anything else is refused.
 */
export function decodePng(file: Uint8Array): Raster {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let colourType = 0;
  let palette: Uint8Array | undefined;
  const data: Uint8Array[] = [];
  while (offset < file.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...file.subarray(offset + 4, offset + 8));
    const chunk = file.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      const depth = chunk[8];
      colourType = chunk[9] ?? 0;
      if (depth !== 8 || chunk[12] !== 0 || ![2, 3, 6].includes(colourType)) throw new Error('Unsupported PNG format in terrain tile');
    } else if (type === 'PLTE') {
      palette = chunk;
    } else if (type === 'IDAT') {
      data.push(chunk);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const channels = colourType === 6 ? 4 : colourType === 2 ? 3 : 1;
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = new Uint8Array(height * stride);
  for (let row = 0; row < height; row += 1) {
    const filter = raw[row * (stride + 1)] ?? 0;
    const source = row * (stride + 1) + 1;
    const target = row * stride;
    for (let i = 0; i < stride; i += 1) {
      const x = raw[source + i] ?? 0;
      const left = i >= channels ? (pixels[target + i - channels] ?? 0) : 0;
      const up = row > 0 ? (pixels[target - stride + i] ?? 0) : 0;
      const upLeft = row > 0 && i >= channels ? (pixels[target - stride + i - channels] ?? 0) : 0;
      const predicted = filter === 1 ? left : filter === 2 ? up : filter === 3 ? (left + up) >> 1 : filter === 4 ? paeth(left, up, upLeft) : 0;
      pixels[target + i] = (x + predicted) & 0xff;
    }
  }
  const rgb = new Uint8Array(width * height * 3);
  for (let p = 0; p < width * height; p += 1) {
    if (colourType === 3) {
      const index = pixels[p] ?? 0;
      rgb.set(palette?.subarray(index * 3, index * 3 + 3) ?? [0, 0, 0], p * 3);
    } else {
      rgb.set(pixels.subarray(p * channels, p * channels + 3), p * 3);
    }
  }
  return { width, height, rgb };
}

/** Position of a point in the world's pixel grid at the tile zoom (Web Mercator). */
function worldPixel(point: Point): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** ZOOM;
  const lat = (point.lat * Math.PI) / 180;
  return {
    x: ((point.lon + 180) / 360) * scale,
    y: ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * scale,
  };
}

/** A tile request that fails is tried once more: S3 now and then drops a connection. */
async function fetchTile(x: number, y: number, attempt = 0): Promise<Raster> {
  try {
    const response = await fetch(`${TILE_URL}/${String(ZOOM)}/${String(x)}/${String(y)}.png`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`Terrain tile ${String(x)}/${String(y)} answered ${String(response.status)}`);
    return decodePng(new Uint8Array(await response.arrayBuffer()));
  } catch (error) {
    if (attempt > 0) throw error;
    await new Promise((resolve) => setTimeout(resolve, 800));
    return fetchTile(x, y, attempt + 1);
  }
}

function decodeHeight(tile: Raster, col: number, row: number): number {
  const i = (row * tile.width + col) * 3;
  return (tile.rgb[i] ?? 0) * 256 + (tile.rgb[i + 1] ?? 0) + (tile.rgb[i + 2] ?? 0) / 256 - 32768;
}

/** Downloads every tile covering the given world-pixel boxes. */
async function tilesFor(boxes: readonly { x0: number; y0: number; x1: number; y1: number }[]): Promise<Map<string, Raster>> {
  const keys = new Set<string>();
  for (const box of boxes) {
    for (let tx = Math.floor(box.x0 / TILE_SIZE); tx <= Math.floor(box.x1 / TILE_SIZE); tx += 1) {
      for (let ty = Math.floor(box.y0 / TILE_SIZE); ty <= Math.floor(box.y1 / TILE_SIZE); ty += 1) keys.add(`${String(tx)}/${String(ty)}`);
    }
  }
  const tiles = new Map<string, Raster>();
  await Promise.all(
    [...keys].map(async (key) => {
      const [x = 0, y = 0] = key.split('/').map(Number);
      tiles.set(key, await fetchTile(x, y));
    }),
  );
  return tiles;
}

function heightAtPixel(tiles: Map<string, Raster>, x: number, y: number): number {
  const tileX = Math.floor(x / TILE_SIZE);
  const tileY = Math.floor(y / TILE_SIZE);
  const tile = tiles.get(`${String(tileX)}/${String(tileY)}`);
  if (tile === undefined) throw new Error('A terrain tile is missing');
  return decodeHeight(tile, Math.min(tile.width - 1, Math.floor(x - tileX * TILE_SIZE)), Math.min(tile.height - 1, Math.floor(y - tileY * TILE_SIZE)));
}

/** Heights in metres at each point, read from the tiles that cover them. */
export async function heightsAt(points: readonly Point[]): Promise<number[]> {
  const pixels = points.map(worldPixel);
  const tiles = await tilesFor(pixels.map((p) => ({ x0: p.x, y0: p.y, x1: p.x, y1: p.y })));
  return pixels.map((p) => heightAtPixel(tiles, p.x, p.y));
}

/**
 * The percentile each cell's height is taken at. The model measures the surface, and roofs
 * and trees only ever raise it, so a low percentile of the cell's pixels is nearer street
 * level than any single pixel, which may land on a roof (docs/accuracy/decision-log.md, D-007).
 */
export const CELL_PERCENTILE = 0.25;

/** The value at `fraction` through the sorted values. */
export function percentile(values: readonly number[], fraction: number): number {
  if (values.length === 0) throw new Error('No values');
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(fraction * (sorted.length - 1))))] ?? 0;
}

/**
 * The height of each square cell `spacingMetres` across centred on each point: the
 * CELL_PERCENTILE of every pixel inside it (about 64 at zoom 12 and 300 m), not one pixel.
 */
export async function cellHeights(points: readonly Point[], spacingMetres: number): Promise<number[]> {
  const boxes = points.map((point) => {
    const centre = worldPixel(point);
    const metresPerPixel = (40_075_016.686 * Math.cos((point.lat * Math.PI) / 180)) / (TILE_SIZE * 2 ** ZOOM);
    const half = spacingMetres / 2 / metresPerPixel;
    return { x0: centre.x - half, y0: centre.y - half, x1: centre.x + half, y1: centre.y + half };
  });
  const tiles = await tilesFor(boxes);
  return boxes.map((box) => {
    const values: number[] = [];
    for (let y = Math.ceil(box.y0); y < box.y1; y += 1) {
      for (let x = Math.ceil(box.x0); x < box.x1; x += 1) values.push(heightAtPixel(tiles, x, y));
    }
    return percentile(values.length > 0 ? values : [heightAtPixel(tiles, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2)], CELL_PERCENTILE);
  });
}

/** The land that drains towards a place, traced from a 21 by 21 grid of 300 m cells. */
export async function fetchCatchment(point: Point): Promise<Catchment> {
  return traceCatchment(await cellHeights(catchmentGrid(point), CATCHMENT_SPACING_METRES));
}
