// =============================================================================
// TEMPORAL TREND PANEL
// React host component for the D3 temporal trend chart.
// Wires Zustand store data → renderer and handles resize.
// Adds a normalize toggle button for z-score multi-variable comparison.
// =============================================================================

import { useRef, useState } from 'react';
import { useStore } from '../../store';
import { useD3 } from '../../hooks/useD3';
import { useResizeObserver } from '../../hooks/useResizeObserver';
import { renderTemporalTrend } from '../../renderers/temporalTrend';
import type { YearlyRecord, MonthlyRecord } from '../../types';
import { DEFAULT_MARGIN } from '../../constants/config';

export function TemporalTrendPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useResizeObserver(containerRef);

  const yearly       = useStore(s => s.yearly);
  const monthly      = useStore(s => s.monthly);
  const variables    = useStore(s => s.variables);
  const yearRange    = useStore(s => s.yearRange);
  const granularity  = useStore(s => s.granularity);
  const completeness = useStore(s => s.completeness);
  const isLoading    = useStore(s => s.isLoading);
  const setYearRange = useStore(s => s.setYearRange);

  const [normalize, setNormalize] = useState(false);

  // Use the finest available data
  const records: (YearlyRecord | MonthlyRecord)[] =
    monthly.length > 0 ? monthly : yearly;

  const svgRef = useD3(
    (svg) => {
      renderTemporalTrend(svg, records, {
        width,
        height,
        margin: DEFAULT_MARGIN,
        variables,
        yearRange,
        onBrush: setYearRange,
        granularity,
        completeness,
        isLoading,
        normalize,
      });
    },
    [records, width, height, variables, yearRange, granularity, completeness, isLoading, normalize],
  );

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative' }}>
      <svg ref={svgRef} style={{ width: '100%', height: '100%' }} />

      {/* Normalize toggle — top-right corner overlay */}
      <button
        onClick={() => setNormalize(n => !n)}
        title={normalize ? 'Switch to raw values' : 'Normalize to z-scores (fixes mixed-unit Y-axis)'}
        style={{
          position:     'absolute',
          top:          6,
          right:        8,
          padding:      '3px 9px',
          fontSize:     10,
          fontWeight:   '600',
          borderRadius: 5,
          border:       `1px solid ${normalize ? '#a770d0' : '#1e3050'}`,
          background:   normalize ? 'rgba(167,112,208,0.18)' : 'rgba(14,24,40,0.7)',
          color:        normalize ? '#c090f0' : '#3a5070',
          cursor:       'pointer',
          transition:   'all 0.15s',
          backdropFilter: 'blur(4px)',
          letterSpacing: '0.04em',
        }}
      >
        {normalize ? 'z-score' : 'raw'}
      </button>
    </div>
  );
}
