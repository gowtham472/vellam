import type { OptionalInput } from '../core/types.ts';

/**
 * Collects the names of optional inputs whose sources failed while one answer was put
 * together, so the answer can say what it rests on.
 */
export class MissingInputs {
  private readonly names = new Set<OptionalInput>();

  add(name: OptionalInput): void {
    this.names.add(name);
  }

  has(name: OptionalInput): boolean {
    return this.names.has(name);
  }

  list(): OptionalInput[] {
    return [...this.names].sort();
  }
}

/**
 * Runs a source the answer can do without. A failure is logged, noted in `missing`, and
 * leaves that part out, so a slow ensemble or marine forecast never costs a resident the
 * whole answer.
 */
export async function optional<T>(
  name: OptionalInput,
  fetcher: (() => Promise<T>) | undefined,
  missing: MissingInputs,
): Promise<T | undefined> {
  if (fetcher === undefined) return undefined;
  try {
    return await fetcher();
  } catch (error) {
    console.warn(`${name} unavailable: ${error instanceof Error ? error.message : String(error)}`);
    missing.add(name);
    return undefined;
  }
}
