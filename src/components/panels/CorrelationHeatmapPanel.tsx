// =============================================================================
// CORRELATION HEATMAP PANEL
// React host for the variable-pair Pearson correlation matrix.
// =============================================================================

import { useRef } from 'react';
import { useStore } from '../../store';
import { useD3 } from '../../hooks/useD3';
import { useResizeObserver } from '../../hooks/useResizeObserver';
import { useCorrelationMatrix } from '../../hooks/useCorrelationMatrix';
import { renderCorrelationHeatmap } from '../../renderers/correlationHeatmap';

const MARGIN = { top: 24, right: 10, bottom: 28, left: 44 };

export function CorrelationHeatmapPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useResizeObserver(containerRef);
  const cells     = useCorrelationMatrix();
  const variables = useStore(s => s.variables);

  const svgRef = useD3(
    (svg) => {
      renderCorrelationHeatmap(svg, cells, { width, height, margin: MARGIN, variables });
    },
    [cells, width, height, variables],
  );

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
      <svg ref={svgRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
