// =============================================================================
// useCorrelationMatrix — Memoized correlation matrix computation
// Returns a CorrelationCell[] derived from the current store's yearly data
// and the active region selection. Only recomputes when those change.
// =============================================================================

import { useMemo } from 'react';
import { useStore } from '../store';
import { computeCorrelationMatrix } from '../data/generators/correlationGenerator';
import type { CorrelationCell } from '../types';

export function useCorrelationMatrix(): CorrelationCell[] {
  const yearly = useStore(s => s.yearly);
  const region = useStore(s => s.region);

  return useMemo(
    () => computeCorrelationMatrix(yearly, region),
    [yearly, region],
  );
}
