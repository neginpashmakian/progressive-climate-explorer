// =============================================================================
// MONTHLY GENERATOR
// Derives monthly records from the yearly records, adding realistic
// seasonal patterns. This is the MEDIUM-granularity level.
//
// Thesis mapping: demonstrates progressive refinement from yearly → monthly.
// The user only sees this data after requesting more detail on a region.
// =============================================================================

import type { MonthlyRecord, YearlyRecord, ClimateVariableId } from '../../types';
import { seededRandom, normalSample } from '../../utils/statistics';

// ─── Seasonal amplitude per variable (peak-to-trough, Northern Hemisphere) ───

const SEASONAL_AMP: Record<ClimateVariableId, number> = {
  temperature:   12,    // winter–summer swing
  precipitation: 0.8,
  humidity:      12,
  wind_speed:    2.5,
  pressure:      4,
};

/**
 * Seasonal phase: month index (0-based) when the variable peaks.
 * Temperature peaks in July (6), pressure in January (0), etc.
 */
const SEASONAL_PEAK_MONTH: Record<ClimateVariableId, number> = {
  temperature:   6,   // July
  precipitation: 0,   // January (NH winter – tropical wet season offset below)
  humidity:      6,
  wind_speed:    1,   // February (stormiest month in NH)
  pressure:      0,
};

/**
 * Generates monthly records for all region×variable×year combinations
 * present in the supplied yearly records.
 *
 * The approach: for each yearly mean value M, we distribute it across
 * 12 months using a sine-based seasonal cycle plus random noise.
 * The monthly mean of the 12 generated values is constrained to ≈ M.
 */
export function generateMonthlyRecords(yearly: YearlyRecord[]): MonthlyRecord[] {
  const records: MonthlyRecord[] = [];

  for (const yr of yearly) {
    const amp    = SEASONAL_AMP[yr.variable];
    const peak   = SEASONAL_PEAK_MONTH[yr.variable];
    const seed   = hashString(`m:${yr.region}:${yr.variable}:${yr.year}`);
    const rng    = seededRandom(seed);

    // Compute the 12 seasonal raw values
    const monthValues: number[] = [];
    for (let m = 0; m < 12; m++) {
      const seasonalOffset = amp * Math.sin(2 * Math.PI * ((m - peak) / 12));
      // Small month-to-month noise on top of the seasonal cycle
      const monthNoise = normalSample(rng, 0, yr.stddev * 0.4);
      monthValues.push(yr.mean + seasonalOffset + monthNoise);
    }

    // Re-centre so the annual mean stays close to the yearly record's mean
    const computedMean = monthValues.reduce((s, v) => s + v, 0) / 12;
    const correction   = yr.mean - computedMean;

    for (let m = 0; m < 12; m++) {
      const val = monthValues[m] + correction;

      // Precipitation cannot be negative
      const finalVal = yr.variable === 'precipitation' ? Math.max(0, val) : val;
      const noise    = normalSample(rng, 0, yr.stddev * 0.3);

      records.push({
        year:     yr.year,
        month:    m + 1,
        region:   yr.region,
        variable: yr.variable,
        mean:     round(finalVal, 2),
        min:      round(finalVal - Math.abs(noise) * 1.5, 2),
        max:      round(finalVal + Math.abs(noise) * 1.5, 2),
        stddev:   round(Math.abs(noise), 3),
        anomaly:  round(yr.anomaly + noise * 0.3, 3),
      });
    }
  }

  return records;
}

function round(v: number, d: number) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h;
}
