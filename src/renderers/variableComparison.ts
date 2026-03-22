// =============================================================================
// VARIABLE COMPARISON RENDERER (D3) — Stat card design
// Shows each variable as a labeled gauge card with value, trend, and range bar.
// =============================================================================

import * as d3 from 'd3';
import type { YearlyRecord, ClimateVariableId, RegionId, Margin } from '../types';
import { VARIABLE_META } from '../constants/config';
import { TRANSITION_DURATION_MS } from '../constants/config';

export interface ComparisonOptions {
  width:        number;
  height:       number;
  margin:       Margin;
  variables:    ClimateVariableId[];
  year:         number;
  activeRegion?: RegionId;
}

export function renderVariableComparison(
  svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
  records: YearlyRecord[],
  options: ComparisonOptions,
): void {
  const { width, height, margin, variables, year, activeRegion } = options;
  const innerW = width  - margin.left - margin.right;
  const innerH = height - margin.top  - margin.bottom;
  if (innerW <= 0 || innerH <= 0 || variables.length === 0) return;

  svg.attr('width', width).attr('height', height);

  let g = svg.select<SVGGElement>('g.comp-root');
  if (g.empty()) g = svg.append('g').attr('class', 'comp-root');
  g.attr('transform', `translate(${margin.left},${margin.top})`);

  // Remove stale children when variable set changes
  g.selectAll('g.card').remove();

  const n     = variables.length;
  const cardH = Math.floor(innerH / n);
  const barTrackH = 5;

  variables.forEach((variable, vi) => {
    const vMeta = VARIABLE_META[variable];
    const cardY = vi * cardH;

    // Data for active region in selected year
    const regionRec = records.find(r =>
      r.variable === variable && r.year === year && r.region === activeRegion
    );
    // All regions for context
    const allRecs = records.filter(r => r.variable === variable && r.year === year);

    const value   = regionRec?.mean   ?? vMeta.baselineMean;
    const trend   = regionRec?.trend  ?? 0;
    const allVals = allRecs.map(r => r.mean);
    const dataMin = allVals.length > 1 ? d3.min(allVals)! : vMeta.range[0];
    const dataMax = allVals.length > 1 ? d3.max(allVals)! : vMeta.range[1];

    // Position of current value on the range bar
    const rangePad  = (vMeta.range[1] - vMeta.range[0]) * 0.05 || 1;
    const scaleMin  = Math.min(vMeta.range[0], dataMin) - rangePad;
    const scaleMax  = Math.max(vMeta.range[1], dataMax) + rangePad;
    const barW      = innerW - 90;  // leave room for value label on right
    const fillFrac  = Math.max(0, Math.min(1, (value - scaleMin) / (scaleMax - scaleMin)));

    const card = g.append('g').attr('class', 'card')
      .attr('transform', `translate(0,${cardY})`);

    // Separator line
    if (vi > 0) {
      card.append('line')
        .attr('x1', 0).attr('x2', innerW)
        .attr('y1', 0).attr('y2', 0)
        .attr('stroke', '#0e1828').attr('stroke-width', 1);
    }

    const midY = cardH / 2;

    // ── Left accent bar ────────────────────────────────────────────────────
    card.append('rect')
      .attr('x', 0).attr('y', midY - 16)
      .attr('width', 3).attr('height', 32).attr('rx', 1.5)
      .attr('fill', vMeta.color).attr('opacity', 0.8);

    // ── Variable name ──────────────────────────────────────────────────────
    card.append('text')
      .attr('x', 10).attr('y', midY - 6)
      .attr('font-size', 10).attr('font-weight', '700')
      .attr('fill', vMeta.color).attr('opacity', 0.9)
      .text(vMeta.label);

    card.append('text')
      .attr('x', 10).attr('y', midY + 6)
      .attr('font-size', 9).attr('fill', '#2a4060')
      .text(vMeta.unit);

    // ── Range track ────────────────────────────────────────────────────────
    const trackX = 88;
    const trackY = midY - barTrackH / 2;

    // Track background
    card.append('rect')
      .attr('x', trackX).attr('y', trackY)
      .attr('width', barW).attr('height', barTrackH).attr('rx', 2.5)
      .attr('fill', '#0a1420');

    // Fill bar
    card.append('rect')
      .attr('class', 'fill-bar')
      .attr('x', trackX).attr('y', trackY)
      .attr('height', barTrackH).attr('rx', 2.5)
      .attr('fill', vMeta.color).attr('opacity', 0.7)
      .attr('width', 0)
      .transition().duration(TRANSITION_DURATION_MS)
      .attr('width', Math.max(4, barW * fillFrac));

    // Range labels (min / max)
    card.append('text')
      .attr('x', trackX).attr('y', midY + 14)
      .attr('font-size', 8).attr('fill', '#1e3050').attr('text-anchor', 'start')
      .text(scaleMin.toFixed(0));

    card.append('text')
      .attr('x', trackX + barW).attr('y', midY + 14)
      .attr('font-size', 8).attr('fill', '#1e3050').attr('text-anchor', 'end')
      .text(scaleMax.toFixed(0));

    // ── Value label (right) ────────────────────────────────────────────────
    card.append('text')
      .attr('x', innerW).attr('y', midY - 2)
      .attr('text-anchor', 'end').attr('font-size', 16).attr('font-weight', '800')
      .attr('fill', vMeta.color)
      .text(value.toFixed(1));

    // ── Trend arrow ────────────────────────────────────────────────────────
    if (trend !== 0) {
      const trendColor = trend > 0 ? '#e07040' : '#4090d0';
      const arrow      = trend > 0 ? '▲' : '▼';
      card.append('text')
        .attr('x', innerW).attr('y', midY + 12)
        .attr('text-anchor', 'end').attr('font-size', 9)
        .attr('fill', trendColor)
        .text(`${arrow} ${Math.abs(trend).toFixed(2)}/dec`);
    }

    // ── Needle marker on track ─────────────────────────────────────────────
    const needleX = trackX + barW * fillFrac;
    card.append('circle')
      .attr('cx', needleX).attr('cy', midY)
      .attr('r', 4.5)
      .attr('fill', vMeta.color)
      .attr('stroke', '#0e1828').attr('stroke-width', 1.5)
      .attr('opacity', 0)
      .transition().duration(TRANSITION_DURATION_MS).delay(200)
      .attr('opacity', 1);
  });
}
