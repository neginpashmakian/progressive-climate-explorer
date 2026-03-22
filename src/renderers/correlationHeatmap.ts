// =============================================================================
// CORRELATION HEATMAP RENDERER (D3) — Redesigned
// Dark-background diverging color scale: no white cells.
// =============================================================================

import * as d3 from 'd3';
import type { CorrelationCell, ClimateVariableId, Margin } from '../types';
import { VARIABLE_META } from '../constants/config';
import { TRANSITION_DURATION_MS } from '../constants/config';

export interface HeatmapOptions {
  width:     number;
  height:    number;
  margin:    Margin;
  variables: ClimateVariableId[];
}

// Custom dark diverging scale: deep-blue → dark-navy → deep-red (no white)
function corrColor(r: number): string {
  if (r >= 0) {
    // 0 → dark, 1 → vivid red
    return d3.interpolateRgb('#0e1828', '#c0392b')(r);
  } else {
    // 0 → dark, -1 → vivid blue
    return d3.interpolateRgb('#0e1828', '#2471a3')(Math.abs(r));
  }
}

export function renderCorrelationHeatmap(
  svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
  cells: CorrelationCell[],
  options: HeatmapOptions,
): void {
  const { width, height, margin, variables } = options;
  const innerW = width  - margin.left - margin.right;
  const innerH = height - margin.top  - margin.bottom;
  if (innerW <= 0 || innerH <= 0) return;

  svg.attr('width', width).attr('height', height);

  let defs = svg.select<SVGDefsElement>('defs');
  if (defs.empty()) defs = svg.append('defs');

  // Legend gradient
  let grad = defs.select<SVGLinearGradientElement>('#hm-legend-grad');
  if (grad.empty()) {
    grad = defs.append('linearGradient').attr('id', 'hm-legend-grad');
  }
  grad.selectAll('stop').remove();
  grad.append('stop').attr('offset', '0%').attr('stop-color', '#2471a3');
  grad.append('stop').attr('offset', '50%').attr('stop-color', '#0e1828');
  grad.append('stop').attr('offset', '100%').attr('stop-color', '#c0392b');

  let g = svg.select<SVGGElement>('g.heatmap-root');
  if (g.empty()) g = svg.append('g').attr('class', 'heatmap-root');
  g.attr('transform', `translate(${margin.left},${margin.top})`);

  // Determine which variables to show
  const activeVars: ClimateVariableId[] = variables.length > 0
    ? variables
    : [...new Set(cells.map(c => c.varA))] as ClimateVariableId[];

  if (activeVars.length === 0) {
    g.selectAll('*').remove();
    g.append('text').attr('x', innerW / 2).attr('y', innerH / 2)
      .attr('text-anchor', 'middle').attr('fill', '#2a4060').attr('font-size', 11)
      .text('No data yet…');
    return;
  }

  const n     = activeVars.length;
  const gap   = 2;
  const cellW = (innerW - gap * (n - 1)) / n;
  const cellH = (innerH - gap * (n - 1)) / n;
  const fontSize = Math.min(cellW, cellH) * 0.26;

  const cellsForVars = cells.filter(
    c => activeVars.includes(c.varA) && activeVars.includes(c.varB)
  );

  // ── Cell backgrounds (always render grid) ─────────────────────────────────
  const allPairs: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) allPairs.push([i, j]);

  g.selectAll<SVGRectElement, [number, number]>('rect.cell-bg')
    .data(allPairs, d => `${d[0]}-${d[1]}`)
    .join('rect').attr('class', 'cell-bg')
    .attr('x', d => d[0] * (cellW + gap))
    .attr('y', d => d[1] * (cellH + gap))
    .attr('width', cellW).attr('height', cellH).attr('rx', 4)
    .attr('fill', d => d[0] === d[1] ? '#111e30' : '#080f1c');

  // ── Filled cells ──────────────────────────────────────────────────────────
  g.selectAll<SVGRectElement, CorrelationCell>('rect.hm-cell')
    .data(cellsForVars, d => `${d.varA}-${d.varB}`)
    .join(
      enter => enter.append('rect').attr('class', 'hm-cell')
        .attr('x',      d => activeVars.indexOf(d.varA) * (cellW + gap))
        .attr('y',      d => activeVars.indexOf(d.varB) * (cellH + gap))
        .attr('width',  cellW).attr('height', cellH).attr('rx', 4)
        .attr('fill',   d => d.varA === d.varB ? '#1a3050' : corrColor(d.r))
        .attr('opacity', 0)
        .call(e => e.transition().duration(TRANSITION_DURATION_MS).attr('opacity', 1)),
      update => update.transition().duration(TRANSITION_DURATION_MS)
        .attr('fill', d => d.varA === d.varB ? '#1a3050' : corrColor(d.r))
        .attr('opacity', 1),
      exit => exit.remove(),
    );

  // ── Value labels ──────────────────────────────────────────────────────────
  g.selectAll<SVGTextElement, CorrelationCell>('text.hm-val')
    .data(cellsForVars, d => `${d.varA}-${d.varB}`)
    .join(
      enter => enter.append('text').attr('class', 'hm-val')
        .attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
        .attr('pointer-events', 'none')
        .attr('x', d => activeVars.indexOf(d.varA) * (cellW + gap) + cellW / 2)
        .attr('y', d => activeVars.indexOf(d.varB) * (cellH + gap) + cellH / 2)
        .attr('font-size', fontSize).attr('font-weight', '700')
        .attr('fill', d => d.varA === d.varB ? '#4a8fe0' : (Math.abs(d.r) > 0.35 ? '#fff' : '#4a7090'))
        .text(d => d.varA === d.varB ? '1.00' : d.r.toFixed(2)),
      update => update
        .attr('font-size', fontSize)
        .attr('x', d => activeVars.indexOf(d.varA) * (cellW + gap) + cellW / 2)
        .attr('y', d => activeVars.indexOf(d.varB) * (cellH + gap) + cellH / 2)
        .attr('fill', d => d.varA === d.varB ? '#4a8fe0' : (Math.abs(d.r) > 0.35 ? '#fff' : '#4a7090'))
        .text(d => d.varA === d.varB ? '1.00' : d.r.toFixed(2)),
      exit => exit.remove(),
    );

  // ── Axis labels ───────────────────────────────────────────────────────────
  const labelFontSize = Math.min(10, cellW * 0.2);

  g.selectAll<SVGTextElement, ClimateVariableId>('text.hm-xlabel')
    .data(activeVars).join('text').attr('class', 'hm-xlabel')
    .attr('x', (_, i) => i * (cellW + gap) + cellW / 2)
    .attr('y', innerH + 14)
    .attr('text-anchor', 'middle')
    .attr('font-size', labelFontSize).attr('font-weight', '600')
    .attr('fill', v => VARIABLE_META[v].color).attr('opacity', 0.75)
    .text(v => VARIABLE_META[v].label.slice(0, 5));

  g.selectAll<SVGTextElement, ClimateVariableId>('text.hm-ylabel')
    .data(activeVars).join('text').attr('class', 'hm-ylabel')
    .attr('x', -6)
    .attr('y', (_, i) => i * (cellH + gap) + cellH / 2)
    .attr('text-anchor', 'end').attr('dominant-baseline', 'central')
    .attr('font-size', labelFontSize).attr('font-weight', '600')
    .attr('fill', v => VARIABLE_META[v].color).attr('opacity', 0.75)
    .text(v => VARIABLE_META[v].label.slice(0, 5));

  // ── Legend bar ────────────────────────────────────────────────────────────
  const legendW = Math.min(innerW * 0.7, 100);
  const legendH = 5;
  const legendX = (innerW - legendW) / 2;
  const legendY = -margin.top + 10;

  let legendG = g.select<SVGGElement>('g.legend');
  if (legendG.empty()) legendG = g.append('g').attr('class', 'legend');
  legendG.attr('transform', `translate(${legendX},${legendY})`);

  legendG.selectAll('rect.leg-bar').data([null]).join('rect').attr('class', 'leg-bar')
    .attr('width', legendW).attr('height', legendH).attr('rx', 2.5)
    .attr('fill', 'url(#hm-legend-grad)').attr('opacity', 0.8);

  const legLabels: [string, number][] = [['−1', 0], ['0', legendW / 2], ['+1', legendW]];
  legendG.selectAll<SVGTextElement, [string, number]>('text.leg-label')
    .data(legLabels).join('text').attr('class', 'leg-label')
    .attr('x', d => d[1]).attr('y', legendH + 9)
    .attr('text-anchor', 'middle').attr('font-size', 8.5).attr('fill', '#2a4060')
    .text(d => d[0]);
}
