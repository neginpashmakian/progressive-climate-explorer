// =============================================================================
// STATISTICS — Lightweight numeric utilities
// Pure functions with no side effects; easy to unit-test independently.
// =============================================================================

/** Arithmetic mean of an array */
export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

/** Population standard deviation */
export function stddev(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const variance = values.reduce((s, v) => s + (v - m) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/** Minimum of an array */
export function min(values: number[]): number {
  return Math.min(...values);
}

/** Maximum of an array */
export function max(values: number[]): number {
  return Math.max(...values);
}

/**
 * Pearson correlation coefficient between two equal-length arrays.
 * Returns 0 if variance is zero to avoid NaN propagation.
 */
export function pearsonR(xs: number[], ys: number[]): number {
  if (xs.length !== ys.length || xs.length === 0) return 0;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom === 0 ? 0 : num / denom;
}

/**
 * Seeded pseudo-random number generator (mulberry32).
 * Deterministic: same seed ⟹ same sequence.
 * Essential for reproducible mock data across renders/reloads.
 */
export function seededRandom(seed: number): () => number {
  let s = seed | 0;
  return function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/** Box-Muller normal sample using a provided uniform RNG */
export function normalSample(rng: () => number, mean: number, sd: number): number {
  const u1 = Math.max(1e-10, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + sd * z;
}

/** Linear interpolation */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Clamp value to [lo, hi] */
export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
