// =============================================================================
// DETAIL PANEL — Detail-on-demand view
// Shows daily area chart, monthly bar chart, or a placeholder depending on
// the current progressive refinement level.
//
// Thesis mapping: "detail-on-demand panel" — the progressive refinement endpoint.
// =============================================================================

import { useRef } from 'react';
import { useStore } from '../../store';
import { useD3 } from '../../hooks/useD3';
import { useResizeObserver } from '../../hooks/useResizeObserver';
import * as d3 from 'd3';
import { VARIABLE_META, TRANSITION_DURATION_MS } from '../../constants/config';
import type { DailyRecord, MonthlyRecord } from '../../types';

export function DetailPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useResizeObserver(containerRef);

  const daily       = useStore(s => s.daily);
  const monthly     = useStore(s => s.monthly);
  const granularity = useStore(s => s.granularity);
  const variables   = useStore(s => s.variables);
  const region      = useStore(s => s.region);

  const svgRef = useD3((svg) => {
    const margin = { top: 20, right: 20, bottom: 36, left: 52 };
    const innerW = width  - margin.left - margin.right;
    const innerH = height - margin.top  - margin.bottom;
    if (innerW <= 0 || innerH <= 0) return;

    svg.attr('width', width).attr('height', height);

    let g = svg.select<SVGGElement>('g.detail-root');
    if (g.empty()) g = svg.append('g').attr('class', 'detail-root');
    g.attr('transform', `translate(${margin.left},${margin.top})`);

    // Helper to create or select a group
    const getOrCreate = (cls: string) => {
      let el = g.select<SVGGElement>(`g.${cls}`);
      if (el.empty()) el = g.append('g').attr('class', cls);
      return el;
    };

    if (granularity === 'daily' && daily.length > 0) {
      // ── Daily area chart ──────────────────────────────────────────────────
      g.selectAll('.month-bar').remove();
      g.selectAll('.placeholder').remove();

      const variable = variables[0];
      const vMeta    = VARIABLE_META[variable];
      const filtered = daily
        .filter(r => r.variable === variable)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      if (filtered.length === 0) { g.selectAll('*').remove(); return; }

      const xExtent = d3.extent(filtered, r => new Date(r.date)) as [Date, Date];
      const xScale  = d3.scaleTime().domain(xExtent).range([0, innerW]);
      const yScale  = d3.scaleLinear()
        .domain([d3.min(filtered, r => r.value)! * 0.97, d3.max(filtered, r => r.value)! * 1.03])
        .range([innerH, 0]).nice();

      const area = d3.area<DailyRecord>()
        .x(r => xScale(new Date(r.date)))
        .y0(innerH).y1(r => yScale(r.value))
        .curve(d3.curveMonotoneX);

      const line = d3.line<DailyRecord>()
        .x(r => xScale(new Date(r.date)))
        .y(r => yScale(r.value))
        .curve(d3.curveMonotoneX);

      g.selectAll<SVGPathElement, DailyRecord[]>('path.detail-area')
        .data([filtered])
        .join(
          e => e.append('path').attr('class', 'detail-area')
            .attr('fill', vMeta.color).attr('opacity', 0.15).attr('d', d => area(d) ?? ''),
          u => u.transition().duration(TRANSITION_DURATION_MS).attr('d', d => area(d) ?? ''),
          x => x.remove(),
        );

      g.selectAll<SVGPathElement, DailyRecord[]>('path.detail-line')
        .data([filtered])
        .join(
          e => e.append('path').attr('class', 'detail-line')
            .attr('fill', 'none').attr('stroke', vMeta.color).attr('stroke-width', 1.5)
            .attr('d', d => line(d) ?? ''),
          u => u.transition().duration(TRANSITION_DURATION_MS).attr('d', d => line(d) ?? ''),
          x => x.remove(),
        );

      getOrCreate('detail-xaxis')
        .attr('transform', `translate(0,${innerH})`)
        .call(d3.axisBottom(xScale).ticks(5).tickFormat(d3.timeFormat('%b %Y') as never) as never);
      getOrCreate('detail-yaxis')
        .call(d3.axisLeft(yScale).ticks(4) as never);

    } else if (granularity === 'monthly' && monthly.length > 0) {
      // ── Monthly bar chart ─────────────────────────────────────────────────
      g.selectAll('.detail-area,.detail-line,.placeholder').remove();

      const variable = variables[0];
      const vMeta    = VARIABLE_META[variable];
      const filtered = monthly
        .filter(r => r.variable === variable && r.region === region)
        .sort((a, b) => (a.year * 12 + a.month) - (b.year * 12 + b.month));

      if (filtered.length === 0) { g.selectAll('*').remove(); return; }

      const keys = filtered.map(r => `${r.year}-${String(r.month).padStart(2, '0')}`);
      const xScale = d3.scaleBand<string>().domain(keys).range([0, innerW]).padding(0.08);
      const yScale = d3.scaleLinear()
        .domain([0, d3.max(filtered, r => r.mean)! * 1.05])
        .range([innerH, 0]).nice();

      g.selectAll<SVGRectElement, MonthlyRecord>('rect.month-bar')
        .data(filtered, r => `${r.year}-${r.month}`)
        .join(
          e => e.append('rect').attr('class', 'month-bar')
            .attr('x', r => xScale(`${r.year}-${String(r.month).padStart(2, '0')}`) ?? 0)
            .attr('width', xScale.bandwidth())
            .attr('y', innerH).attr('height', 0)
            .attr('fill', vMeta.color).attr('opacity', 0.75).attr('rx', 1)
            .call(e2 => e2.transition().duration(TRANSITION_DURATION_MS)
              .attr('y', r => yScale(r.mean))
              .attr('height', r => innerH - yScale(r.mean))),
          u => u.transition().duration(TRANSITION_DURATION_MS)
            .attr('y', r => yScale(r.mean))
            .attr('height', r => innerH - yScale(r.mean)),
          x => x.remove(),
        );

      const yearTicks = filtered
        .filter(r => r.month === 1)
        .map(r => `${r.year}-01`);

      getOrCreate('detail-xaxis')
        .attr('transform', `translate(0,${innerH})`)
        .call(d3.axisBottom(xScale).tickValues(yearTicks)
          .tickFormat(k => (k as string).split('-')[0]) as never);
      getOrCreate('detail-yaxis')
        .call(d3.axisLeft(yScale).ticks(4) as never);

    } else {
      // ── Placeholder ───────────────────────────────────────────────────────
      g.selectAll('*').remove();
      g.append('text').attr('class', 'placeholder')
        .attr('x', innerW / 2).attr('y', innerH / 2)
        .attr('text-anchor', 'middle')
        .attr('fill', '#3a4a5a').attr('font-size', 13)
        .text('Select a region → load monthly → load daily for full detail');
    }

    svg.selectAll('.domain').attr('stroke', '#2a3a4a');
    svg.selectAll('.tick line').attr('stroke', '#2a3a4a');
    svg.selectAll('.tick text').attr('fill', '#778').attr('font-size', '10px');
  }, [daily, monthly, granularity, variables, region, width, height]);

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
      <svg ref={svgRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
