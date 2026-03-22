// =============================================================================
// VARIABLE COMPARISON PANEL
// Renders a small-multiples bar chart comparing variable values across regions.
// =============================================================================

import { useRef } from 'react';
import { useStore } from '../../store';
import { useD3 } from '../../hooks/useD3';
import { useResizeObserver } from '../../hooks/useResizeObserver';
import { renderVariableComparison } from '../../renderers/variableComparison';

const MARGIN = { top: 10, right: 20, bottom: 16, left: 10 };

export function VariableComparisonPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useResizeObserver(containerRef);

  const yearly       = useStore(s => s.yearly);
  const variables    = useStore(s => s.variables);
  const yearRange    = useStore(s => s.yearRange);
  const activeRegion = useStore(s => s.region);

  // Show the most recent year within the selected range
  const year = yearRange[1];

  const svgRef = useD3(
    (svg) => {
      renderVariableComparison(svg, yearly, {
        width, height, margin: MARGIN, variables, year, activeRegion,
      });
    },
    [yearly, width, height, variables, year, activeRegion],
  );

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
      <svg ref={svgRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
