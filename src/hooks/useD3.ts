// =============================================================================
// useD3
// Generic hook that attaches a D3 render function to a React ref.
// Runs the render callback whenever the specified dependencies change.
//
// Usage:
//   const svgRef = useD3((svg) => { /* D3 code here */ }, [data, width]);
//
// This pattern keeps D3 imperative code out of React components while
// preserving correct React lifecycle management.
// =============================================================================

import { useRef, useEffect, type RefObject } from 'react';
import * as d3 from 'd3';

/**
 * @param renderFn  Function that receives a D3 selection of the SVG element
 * @param deps      React dependency array — re-runs renderFn when any dep changes
 */
export function useD3(
  renderFn: (svg: d3.Selection<SVGSVGElement, unknown, null, undefined>) => void,
  deps: React.DependencyList,
): RefObject<SVGSVGElement | null> {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const svg = d3.select(ref.current);
    renderFn(svg);
    // No cleanup needed — each render call manages its own SVG state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return ref;
}
