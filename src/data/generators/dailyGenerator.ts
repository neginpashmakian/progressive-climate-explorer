// =============================================================================
// DAILY GENERATOR
// Derives daily records from monthly records. This is the FINEST granularity
// level — the "full resolution" data that users drill into.
//
// Thesis mapping: daily data is the endpoint of progressive refinement.
// It is only generated when the user explicitly requests more detail,
// simulating the cost of fine-grained data retrieval from ERA5.
//
// Performance note: we only generate daily data for ONE region × variable
// at a time (the current user selection) to keep the browser responsive.
// =============================================================================

import type { DailyRecord, MonthlyRecord, ClimateVariableId, RegionId } from '../../types';
import { seededRandom, normalSample } from '../../utils/statistics';

// Number of days in each month (non-leap simplified)
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * Generates daily records for a specific region and variable subset of
 * the provided monthly records.
 *
 * @param monthly  All monthly records (or the filtered subset for one region+variable)
 * @param region   Target region (used for deterministic seeding)
 * @param variable Target variable
 */
export function generateDailyRecords(
  monthly: MonthlyRecord[],
  region: RegionId,
  variable: ClimateVariableId,
): DailyRecord[] {
  const records: DailyRecord[] = [];

  // Filter to only the relevant region × variable records
  const relevant = monthly.filter(
    m => m.region === region && m.variable === variable,
  );

  for (const mr of relevant) {
    const daysInMonth = DAYS_IN_MONTH[mr.month - 1];
    const seed        = hashString(`d:${region}:${variable}:${mr.year}:${mr.month}`);
    const rng         = seededRandom(seed);

    // Daily values are drawn from a normal distribution centred on the monthly mean
    // with stddev matching the monthly stddev (weather-scale variability).
    const dailyNoise = mr.stddev > 0 ? mr.stddev * 1.2 : 0.5;

    // Compute a raw sequence then re-centre to match the monthly mean exactly
    const raws: number[] = [];
    for (let d = 0; d < daysInMonth; d++) {
      raws.push(normalSample(rng, mr.mean, dailyNoise));
    }
    const computedMean = raws.reduce((s, v) => s + v, 0) / raws.length;
    const correction   = mr.mean - computedMean;

    for (let d = 0; d < daysInMonth; d++) {
      let value = raws[d] + correction;
      if (variable === 'precipitation') value = Math.max(0, value);

      const dateStr = `${mr.year}-${pad(mr.month)}-${pad(d + 1)}`;

      records.push({
        date:     dateStr,
        year:     mr.year,
        month:    mr.month,
        day:      d + 1,
        region,
        variable,
        value:    round(value, 2),
        anomaly:  round(mr.anomaly + normalSample(rng, 0, mr.stddev * 0.2), 3),
      });
    }
  }

  return records;
}

function pad(n: number) {
  return String(n).padStart(2, '0');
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
