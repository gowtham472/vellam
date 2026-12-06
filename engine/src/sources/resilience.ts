/**
 * Guards for calls to services Vellam does not run.
 *
 * Each source already retries brief failures itself. A breaker adds the other half: once a
 * source has failed several times in a row it is taken to be down, and calls fail at once
 * for a cooling-off period instead of each one waiting through its own timeouts and retries.
 * During an outage that is the difference between a city snapshot that finishes in seconds
 * with every place marked stale, and one that times out with nothing.
 *
 * State lives in the function instance, which is what matters: a Lambda instance serving
 * many requests, or a batch job asking about hundreds of places, learns of an outage once.
 */

export class SourceUnavailableError extends Error {
  readonly source: string;

  constructor(source: string, retryInMs: number) {
    super(`${source} is treated as unavailable for another ${String(Math.ceil(retryInMs / 1000))} s after repeated failures`);
    this.name = 'SourceUnavailableError';
    this.source = source;
  }
}

export interface BreakerOptions {
  /** Consecutive failures that open the breaker. */
  readonly failures?: number;
  /** How long it stays open before one trial call is let through. */
  readonly cooldownMs?: number;
  readonly now?: () => number;
}

export type BreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export class CircuitBreaker {
  readonly name: string;
  private readonly limit: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;
  private failures = 0;
  private openedAt: number | undefined;
  private trialRunning = false;

  constructor(name: string, options: BreakerOptions = {}) {
    this.name = name;
    this.limit = options.failures ?? 4;
    this.cooldownMs = options.cooldownMs ?? 60_000;
    this.now = options.now ?? Date.now;
  }

  get state(): BreakerState {
    if (this.openedAt === undefined) return 'CLOSED';
    return this.now() - this.openedAt >= this.cooldownMs ? 'HALF_OPEN' : 'OPEN';
  }

  async run<T>(call: () => Promise<T>): Promise<T> {
    const state = this.state;
    if (state === 'OPEN' || (state === 'HALF_OPEN' && this.trialRunning)) {
      throw new SourceUnavailableError(this.name, this.cooldownMs - (this.now() - (this.openedAt ?? 0)));
    }
    const trial = state === 'HALF_OPEN';
    if (trial) this.trialRunning = true;
    try {
      const result = await call();
      this.failures = 0;
      this.openedAt = undefined;
      return result;
    } catch (error) {
      this.failures += 1;
      // A failed trial reopens at once; otherwise the breaker opens on reaching the limit.
      if (trial || this.failures >= this.limit) {
        if (this.openedAt === undefined || trial) console.error(`${this.name} marked unavailable`, { failures: this.failures });
        this.openedAt = this.now();
      }
      throw error;
    } finally {
      if (trial) this.trialRunning = false;
    }
  }
}

/** Wraps a source function so every call goes through the breaker. */
export function guarded<A extends unknown[], T>(breaker: CircuitBreaker, call: (...args: A) => Promise<T>): (...args: A) => Promise<T> {
  return (...args: A) => breaker.run(() => call(...args));
}
