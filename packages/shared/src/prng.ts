/**
 * Deterministic seeded PRNG (Mulberry32) & smooth 1D value noise
 * used by the server-authoritative RaceEngine for reproducible races.
 */
export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Returns a float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns a float in [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Returns an integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }
}

function hashInt(n: number, seed: number): number {
  let x = (n ^ seed) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = x ^ (x >>> 16);
  return ((x >>> 0) / 4294967296) * 2 - 1; // [-1, 1]
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * Smooth 1D seeded value noise returning values in [-1, 1].
 * Keeps races dynamic and close even when no gifts are sent.
 */
export function smoothNoise1D(x: number, seed: number): number {
  const x0 = Math.floor(x);
  const x1 = x0 + 1;
  const frac = smoothstep(x - x0);
  const v0 = hashInt(x0, seed);
  const v1 = hashInt(x1, seed);
  return v0 + (v1 - v0) * frac;
}
