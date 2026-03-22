// =============================================================================
// YEARLY GENERATOR
// Produces synthetic ERA5-like yearly aggregate records for every
// region × variable combination across the full time span.
//
// Design rationale (thesis mapping):
//   • Yearly data is the COARSEST level in the progressive hierarchy.
//   • It loads first so the user sees an overview immediately.
//   • Climate signals: warming trend, regional biases, interannual variability.
// =============================================================================

import type { YearlyRecord, ClimateVariableId } from '../../types';
import {
  DATA_START_YEAR, DATA_END_YEAR,
  ALL_VARIABLES, ALL_REGIONS,
  VARIABLE_META, REGION_META,
  BASELINE_START, BASELINE_END,
} from '../../constants/config';
import {
  seededRandom, normalSample, mean,
} from '../../utils/statistics';

// ─── Per-variable trend parameters ────────────────────────────────────────────

/** Warming / drying rates per variable per decade, reflecting known ERA5 signals */
const TREND_PER_DECADE: Record<ClimateVariableId, number> = {
  temperature:   0.18,   // +0.18°C/decade (IPCC-inspired)
  precipitation: 0.05,   // slight increase globally
  humidity:      0.30,   // % per decade
  wind_speed:    -0.10,  // slight stilling
  pressure:      -0.05,
};

/** Interannual noise amplitude per variable */
const NOISE_AMP: Record<ClimateVariableId, number> = {
  temperature:   1.2,
  precipitation: 0.4,
  humidity:      4.0,
  wind_speed:    1.0,
  pressure:      3.0,
};

// ─── Main generator ────────────────────────────────────────────────────────────

/**
 * Generates all yearly records.
 * Calling this with the same seed always returns identical data —
 * important for stable progressive-refinement comparisons.
 */
export function generateYearlyRecords(): YearlyRecord[] {
  const records: YearlyRecord[] = [];

  for (const region of ALL_REGIONS) {
    const rMeta = REGION_META[region];

    for (const variable of ALL_VARIABLES) {
      const vMeta  = VARIABLE_META[variable];
      const trend  = TREND_PER_DECADE[variable];
      const noise  = NOISE_AMP[variable];
      // Use a deterministic seed per region+variable so data is reproducible
      const seed   = hashString(`${region}:${variable}`);
      const rng    = seededRandom(seed);

      // Generate raw yearly values first, then compute anomalies vs baseline
      const rawValues: Array<{ year: number; value: number }> = [];

      for (let year = DATA_START_YEAR; year <= DATA_END_YEAR; year++) {
        const yearsFromStart = year - DATA_START_YEAR;
        const trendOffset    = (trend / 10) * yearsFromStart;

        // Regional offset shifts the mean (e.g. Africa is hotter)
        let regionOffset = 0;
        if (variable === 'temperature')   regionOffset = rMeta.tempOffset;
        if (variable === 'humidity')      regionOffset = rMeta.humidOffset;
        if (variable === 'precipitation') {
          // Scale applied multiplicatively below
        }

        const base  = vMeta.baselineMean + regionOffset + trendOffset;
        let   value = normalSample(rng, base, noise);

        // Precipitation cannot be negative; scale by region factor
        if (variable === 'precipitation') {
          value = Math.max(0, value) * rMeta.precipScale;
        }

        rawValues.push({ year, value });
      }

      // Compute baseline mean from the reference period (1990–2020)
      const baselineValues = rawValues
        .filter(({ year }) => year >= BASELINE_START && year <= BASELINE_END)
        .map(({ value }) => value);
      const baselineMean = mean(baselineValues);

      // Build final YearlyRecord objects
      for (const { year, value } of rawValues) {
        const anomaly = value - baselineMean;
        // Approximate stddev from ±noise range (simplified for synthetic data)
        const sd = noise * 0.6;

        records.push({
          year,
          region,
          variable,
          mean:    round(value, 2),
          min:     round(value - sd * 1.5, 2),
          max:     round(value + sd * 1.5, 2),
          stddev:  round(sd, 3),
          trend:   round(trend, 3),
          anomaly: round(anomaly, 3),
        });
      }
    }
  }

  return records;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function round(v: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}

/** Simple string → integer hash for seeding */
function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h;
}
