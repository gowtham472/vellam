import { readFileSync } from 'node:fs';
import { parseCityPacks } from '../src/data/cities.ts';
import { CHENNAI } from '../src/data/reference.ts';
import { gridPoints } from '../src/pipeline/grid.ts';

const path = process.argv[2] ?? new URL('../src/data/city-packs.json', import.meta.url);
const extra = parseCityPacks(JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')), CHENNAI);
for (const pack of [CHENNAI, ...extra]) {
  const count = gridPoints(pack.grid, pack.grid.step).length;
  console.log(pack.id, pack.revision, pack.places.length, 'places,', count, 'grid cells, history through', pack.history?.through ?? 'unavailable');
}

