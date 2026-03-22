// =============================================================================
// CORRELATION GENERATOR
// Computes a variable-pair Pearson correlation matrix from yearly records.
// Used by the CorrelationHeatmap view to show multivariate relationships.
//
// Thesis mapping: supports the "relationship / correlation view" requirement
// and the multivariate ensemble analysis goal of the thesis.
// =============================================================================

import type { CorrelationCell, YearlyRecord, ClimateVariableId, RegionId } from '../../types';
import { ALL_VARIABLES } from '../../constants/config';
import { pearsonR } from '../../utils/statistics';

/**
 * Given a set of yearly records for a specific region, compute the
 * N×N correlation matrix for all variable pairs.
 *
 * Pairs where (varA === varB) get r = 1 by definition.
 */
export function computeCorrelationMatrix(
  yearly: YearlyRecord[],
  region: RegionId,
): CorrelationCell[] {
  const cells: CorrelationCell[] = [];

  // Build a map: variable → time series of annual means for this region
  const series: Partial<Record<ClimateVariableId, number[]>> = {};
  for (const variable of ALL_VARIABLES) {
    series[variable] = yearly
      .filter(r => r.region === region && r.variable === variable)
      .sort((a, b) => a.year - b.year)
      .map(r => r.mean);
  }

  for (const varA of ALL_VARIABLES) {
    for (const varB of ALL_VARIABLES) {
      const xs = series[varA] ?? [];
      const ys = series[varB] ?? [];
      cells.push({
        varA,
        varB,
        r: varA === varB ? 1 : pearsonR(xs, ys),
      });
    }
  }

  return cells;
}
