// =============================================================================
// TEMPORAL TREND RENDERER (D3)
// Multi-line chart with hover crosshair tooltip.
// Supports:
//   • completeness-scaled opacity (uncertainty communication)
//   • z-score normalization toggle (multi-unit Y-axis fix)
//   • anomaly band highlighting (years > 1.5σ from per-variable mean)
// =============================================================================

import * as d3 from 'd3';
import type { YearlyRecord, MonthlyRecord, ClimateVariableId, YearRange, Margin } from '../types';
import { VARIABLE_META, TRANSITION_DURATION_MS } from '../constants/config';

export interface TemporalTrendOptions {
  width:        number;
  height:       number;
  margin:       Margin;
  variables:    ClimateVariableId[];
  yearRange:    YearRange;
  onBrush:      (range: YearRange) => void;
  granularity:  'yearly' | 'monthly' | 'daily';
  completeness?: number;   // 0–1; scales opacity when loading
  isLoading?:   boolean;
  normalize?:   boolean;   // z-score each variable independently
}

type AggRecord = YearlyRecord | MonthlyRecord;

function toFractionalYear(r: AggRecord): number {
  return 'month' in r ? r.year + (r.month - 1) / 12 : r.year;
}

/** Z-score a series: returns parallel array of standardized values. */
function zScore(values: number[]): number[] {
  if (values.length === 0) return [];
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const std  = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length) || 1;
  return values.map(v => (v - mean) / std);
}

export function renderTemporalTrend(
  svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
  records: AggRecord[],
  options: TemporalTrendOptions,
): void {
  const {
    width, height, margin, variables, yearRange, granularity,
    completeness = 1, isLoading = false, normalize = false,
  } = options;

  const innerW = width  - margin.left - margin.right;
  const innerH = height - margin.top  - margin.bottom;
  if (innerW <= 0 || innerH <= 0) return;

  // ── Opacity scaling by completeness ──────────────────────────────────────
  // While loading, visual elements fade in proportionally to data completeness
  // (SampleAction pattern: uncertainty encoded as reduced opacity/saturation).
  const lineOpacity = isLoading ? 0.4 + 0.6 * completeness : 1;
  const bandOpacity = isLoading ? 0.04 + 0.12 * completeness : 0.08;
  const glowOpacity = isLoading ? 0.06 + 0.10 * completeness : 0.15;

  svg.attr('width', width).attr('height', height)
    .style('background', 'transparent');

  // ── Defs: clip path ────────────────────────────────────────────────────────
  let defs = svg.select<SVGDefsElement>('defs');
  if (defs.empty()) defs = svg.append('defs');

  defs.selectAll('clipPath#trend-clip').data([null]).join(
    enter => enter.append('clipPath').attr('id', 'trend-clip')
      .append('rect').attr('width', innerW).attr('height', innerH).selection(),
    update => { update.select('rect').attr('width', innerW).attr('height', innerH); return update; },
  );

  // Root group
  let g = svg.select<SVGGElement>('g.trend-root');
  if (g.empty()) g = svg.append('g').attr('class', 'trend-root');
  g.attr('transform', `translate(${margin.left},${margin.top})`);

  // ── Scales ─────────────────────────────────────────────────────────────────
  const filteredRecords = records.filter(r => {
    const x = toFractionalYear(r);
    return x >= yearRange[0] && x <= yearRange[1] + 1;
  });

  const xScale = d3.scaleLinear()
    .domain([yearRange[0], yearRange[1] + (granularity !== 'yearly' ? 1 : 0)])
    .range([0, innerW]);

  // ── Build per-variable z-scored data (if normalize=true) ──────────────────
  // Map: variable → { record, displayY }[]
  const varDisplayData = new Map<ClimateVariableId, { rec: AggRecord; y: number }[]>();
  for (const variable of variables) {
    const vData = filteredRecords
      .filter(r => r.variable === variable)
      .sort((a, b) => toFractionalYear(a) - toFractionalYear(b));

    if (normalize) {
      const zVals = zScore(vData.map(r => r.mean));
      varDisplayData.set(variable, vData.map((r, i) => ({ rec: r, y: zVals[i] })));
    } else {
      varDisplayData.set(variable, vData.map(r => ({ rec: r, y: r.mean })));
    }
  }

  // Combined Y domain across all variables
  const allDisplayY = [...varDisplayData.values()].flatMap(arr => arr.map(d => d.y));
  const yExtent: [number, number] = allDisplayY.length > 0
    ? [d3.min(allDisplayY)! * (normalize ? 1.15 : 0.95), d3.max(allDisplayY)! * (normalize ? 1.15 : 1.05)]
    : [0, 1];

  const yScale = d3.scaleLinear()
    .domain(yExtent)
    .range([innerH, 0])
    .nice();

  // ── Grid lines ─────────────────────────────────────────────────────────────
  let gridG = g.select<SVGGElement>('g.grid');
  if (gridG.empty()) gridG = g.insert('g', ':first-child').attr('class', 'grid');
  gridG.transition().duration(TRANSITION_DURATION_MS)
    .call(
      d3.axisLeft(yScale).ticks(6).tickSize(-innerW).tickFormat(() => '') as
        d3.ValueFn<SVGGElement, unknown, void>,
    );
  gridG.select('.domain').remove();
  gridG.selectAll('.tick line')
    .attr('stroke', 'rgba(255,255,255,0.05)')
    .attr('stroke-dasharray', '4,4');

  // Vertical grid lines
  let vGridG = g.select<SVGGElement>('g.v-grid');
  if (vGridG.empty()) vGridG = g.insert('g', ':first-child').attr('class', 'v-grid');
  const xTicks = xScale.ticks(Math.min(8, Math.round(innerW / 80)));
  vGridG.selectAll('line.v-tick').data(xTicks).join('line')
    .attr('class', 'v-tick')
    .attr('x1', d => xScale(d)).attr('x2', d => xScale(d))
    .attr('y1', 0).attr('y2', innerH)
    .attr('stroke', 'rgba(255,255,255,0.04)')
    .attr('stroke-dasharray', '4,4');

  // ── Axes ───────────────────────────────────────────────────────────────────
  const xAxis = d3.axisBottom(xScale)
    .tickFormat(d => String(Math.round(+d)))
    .ticks(Math.min(8, Math.round(innerW / 80)));

  const yAxis = d3.axisLeft(yScale).ticks(6).tickSize(4);

  let xAxisG = g.select<SVGGElement>('g.x-axis');
  if (xAxisG.empty()) xAxisG = g.append('g').attr('class', 'x-axis');
  xAxisG.attr('transform', `translate(0,${innerH})`)
    .transition().duration(TRANSITION_DURATION_MS)
    .call(xAxis as d3.ValueFn<SVGGElement, unknown, void>);
  xAxisG.select('.domain').attr('stroke', '#1e2d45');
  xAxisG.selectAll('.tick line').attr('stroke', '#1e2d45');
  xAxisG.selectAll('.tick text').attr('fill', '#4a6080').attr('font-size', '10px');

  let yAxisG = g.select<SVGGElement>('g.y-axis');
  if (yAxisG.empty()) yAxisG = g.append('g').attr('class', 'y-axis');
  yAxisG.transition().duration(TRANSITION_DURATION_MS)
    .call(yAxis as d3.ValueFn<SVGGElement, unknown, void>);
  yAxisG.select('.domain').attr('stroke', '#1e2d45');
  yAxisG.selectAll('.tick line').attr('stroke', '#1e2d45');
  yAxisG.selectAll('.tick text').attr('fill', '#4a6080').attr('font-size', '10px');

  // Y-axis label
  let yLabel = g.select<SVGTextElement>('text.y-label');
  if (yLabel.empty()) {
    yLabel = g.append('text').attr('class', 'y-label')
      .attr('text-anchor', 'middle').attr('font-size', '10px');
  }
  const unitStr = normalize
    ? 'z-score'
    : variables.length === 1
      ? VARIABLE_META[variables[0]].unit
      : 'mixed units';
  yLabel
    .attr('fill', normalize ? '#a770d0' : '#3a5070')
    .attr('transform', `rotate(-90) translate(${-innerH / 2},${-margin.left + 12})`)
    .text(unitStr);

  // ── Anomaly bands (yearly granularity only) ────────────────────────────────
  // For each variable, mark years where |value - mean| > 1.5σ with a
  // translucent colored vertical band behind all lines.
  let anomalyG = g.select<SVGGElement>('g.anomaly-bands');
  if (anomalyG.empty()) anomalyG = g.insert('g', 'g.lines').attr('class', 'anomaly-bands');
  anomalyG.selectAll('*').remove();

  if (granularity === 'yearly') {
    for (const variable of variables) {
      const vRecords = filteredRecords
        .filter(r => r.variable === variable && !('month' in r)) as YearlyRecord[];
      if (vRecords.length < 3) continue;

      const vals  = vRecords.map(r => r.mean);
      const mean  = vals.reduce((s, v) => s + v, 0) / vals.length;
      const std   = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length);
      const color = VARIABLE_META[variable].color;

      vRecords.forEach(r => {
        if (Math.abs(r.mean - mean) > 1.5 * std) {
          const x = xScale(r.year) - (xScale(1) - xScale(0)) * 0.45;
          const w = (xScale(1) - xScale(0)) * 0.9;
          anomalyG.append('rect')
            .attr('x', x).attr('y', 0)
            .attr('width', Math.max(1, w)).attr('height', innerH)
            .attr('clip-path', 'url(#trend-clip)')
            .attr('fill', color).attr('opacity', 0.10);
        }
      });
    }
  }

  // ── Lines per variable ─────────────────────────────────────────────────────
  let linesG = g.select<SVGGElement>('g.lines');
  if (linesG.empty()) linesG = g.append('g').attr('class', 'lines');

  for (const variable of variables) {
    const displayData = varDisplayData.get(variable) ?? [];
    const vData = displayData.map(d => d.rec);
    const color = VARIABLE_META[variable].color;

    const lineGen = d3.line<{ rec: AggRecord; y: number }>()
      .x(d => xScale(toFractionalYear(d.rec)))
      .y(d => yScale(d.y))
      .curve(d3.curveMonotoneX);

    const areaGen = d3.area<{ rec: AggRecord; y: number }>()
      .x(d  => xScale(toFractionalYear(d.rec)))
      .y0(() => yScale(yExtent[0]))
      .y1(d => Math.max(0, Math.min(innerH, yScale(
        Math.max(yExtent[0], Math.min(yExtent[1], d.y - (normalize ? 0.3 : d.rec.stddev)))
      )))
      )
      .curve(d3.curveMonotoneX);

    // Uncertainty band
    linesG.selectAll<SVGPathElement, typeof displayData>(`path.band-${variable}`)
      .data(displayData.length > 0 ? [displayData] : [])
      .join(
        e => e.append('path').attr('class', `band-${variable}`)
          .attr('clip-path', 'url(#trend-clip)')
          .attr('fill', color).attr('opacity', 0)
          .call(enter => enter.transition().duration(TRANSITION_DURATION_MS)
            .attr('opacity', bandOpacity).attr('d', d => areaGen(d) ?? '')),
        u => u.transition().duration(TRANSITION_DURATION_MS)
          .attr('d', d => areaGen(d) ?? '').attr('opacity', bandOpacity),
        x => x.remove(),
      );

    // Glow stroke
    linesG.selectAll<SVGPathElement, typeof displayData>(`path.line-glow-${variable}`)
      .data(displayData.length > 0 ? [displayData] : [])
      .join(
        e => e.append('path').attr('class', `line-glow-${variable}`)
          .attr('clip-path', 'url(#trend-clip)')
          .attr('fill', 'none').attr('stroke', color)
          .attr('stroke-width', 6).attr('opacity', 0)
          .style('filter', 'blur(4px)')
          .call(enter => enter.transition().duration(TRANSITION_DURATION_MS)
            .attr('opacity', glowOpacity).attr('d', d => lineGen(d) ?? '')),
        u => u.transition().duration(TRANSITION_DURATION_MS)
          .attr('d', d => lineGen(d) ?? '').attr('opacity', glowOpacity),
        x => x.remove(),
      );

    // Main line
    linesG.selectAll<SVGPathElement, typeof displayData>(`path.line-${variable}`)
      .data(displayData.length > 0 ? [displayData] : [])
      .join(
        e => e.append('path').attr('class', `line-${variable}`)
          .attr('clip-path', 'url(#trend-clip)')
          .attr('fill', 'none').attr('stroke', color)
          .attr('stroke-width', 2).attr('opacity', 0)
          .call(enter => enter.transition().duration(TRANSITION_DURATION_MS)
            .attr('opacity', lineOpacity).attr('d', d => lineGen(d) ?? '')),
        u => u.transition().duration(TRANSITION_DURATION_MS)
          .attr('d', d => lineGen(d) ?? '').attr('opacity', lineOpacity),
        x => x.remove(),
      );

    // Dots for coarse yearly data
    if (!('month' in (vData[0] ?? {})) && vData.length < 50) {
      linesG.selectAll<SVGCircleElement, { rec: AggRecord; y: number }>(`circle.dot-${variable}`)
        .data(displayData, d => `${d.rec.year}-${d.rec.variable}`)
        .join(
          e => e.append('circle').attr('class', `dot-${variable}`)
            .attr('clip-path', 'url(#trend-clip)')
            .attr('r', 4).attr('fill', color)
            .attr('stroke', '#0e1520').attr('stroke-width', 1.5)
            .attr('cx', d => xScale(toFractionalYear(d.rec)))
            .attr('cy', d => yScale(d.y))
            .attr('opacity', 0)
            .call(enter => enter.transition().duration(TRANSITION_DURATION_MS)
              .attr('opacity', lineOpacity * 0.9)),
          u => u.transition().duration(TRANSITION_DURATION_MS)
            .attr('cx', d => xScale(toFractionalYear(d.rec)))
            .attr('cy', d => yScale(d.y)).attr('opacity', lineOpacity * 0.9),
          x => x.remove(),
        );
    } else {
      linesG.selectAll(`circle.dot-${variable}`).remove();
    }
  }

  // ── Hover crosshair + tooltip ──────────────────────────────────────────────
  g.selectAll('g.crosshair-group').remove();

  const crosshairG = g.append('g').attr('class', 'crosshair-group')
    .style('display', 'none');

  crosshairG.append('line').attr('class', 'crosshair-line')
    .attr('y1', 0).attr('y2', innerH)
    .attr('stroke', 'rgba(255,255,255,0.2)')
    .attr('stroke-width', 1)
    .attr('stroke-dasharray', '4,3');

  const tooltip = crosshairG.append('g').attr('class', 'tooltip-box');
  const tooltipBg = tooltip.append('rect')
    .attr('rx', 6).attr('ry', 6)
    .attr('fill', '#0a1424')
    .attr('stroke', '#1e3050')
    .attr('stroke-width', 1);
  const tooltipYear = tooltip.append('text')
    .attr('class', 'tt-year')
    .attr('fill', '#7ab8ff')
    .attr('font-size', '11px')
    .attr('font-weight', '700');

  const hoverDots: d3.Selection<SVGCircleElement, unknown, null, undefined>[] = [];
  const hoverTexts: d3.Selection<SVGTextElement, unknown, null, undefined>[] = [];
  for (const variable of variables) {
    hoverDots.push(
      crosshairG.append('circle')
        .attr('r', 5)
        .attr('fill', VARIABLE_META[variable].color)
        .attr('stroke', '#0e1520').attr('stroke-width', 1.5)
        .attr('class', `hover-dot-${variable}`)
    );
    hoverTexts.push(
      tooltip.append('text')
        .attr('fill', VARIABLE_META[variable].color)
        .attr('font-size', '10px')
        .attr('class', `hover-text-${variable}`)
    );
  }

  g.selectAll('rect.mouse-overlay').remove();
  g.append('rect')
    .attr('class', 'mouse-overlay')
    .attr('width', innerW).attr('height', innerH)
    .attr('fill', 'transparent')
    .style('cursor', 'crosshair')
    .on('mousemove', function(event: MouseEvent) {
      const [mx] = d3.pointer(event, this as SVGRectElement);
      const xVal = xScale.invert(mx);

      crosshairG.style('display', null);
      crosshairG.select('line.crosshair-line').attr('x1', mx).attr('x2', mx);

      const lines: { variable: ClimateVariableId; displayY: number; rawMean: number; unit: string }[] = [];
      for (const variable of variables) {
        const dData = varDisplayData.get(variable) ?? [];
        if (dData.length === 0) continue;
        const nearest = dData.reduce((prev, curr) =>
          Math.abs(toFractionalYear(curr.rec) - xVal) < Math.abs(toFractionalYear(prev.rec) - xVal) ? curr : prev
        );
        lines.push({
          variable,
          displayY: nearest.y,
          rawMean:  nearest.rec.mean,
          unit:     VARIABLE_META[variable].unit,
        });

        crosshairG.select<SVGCircleElement>(`.hover-dot-${variable}`)
          .attr('cx', mx)
          .attr('cy', yScale(nearest.y));
      }

      const dispYear = granularity === 'yearly'
        ? String(Math.round(xVal))
        : `${Math.floor(xVal)}.${String(Math.round((xVal % 1) * 12 + 1)).padStart(2, '0')}`;

      const ttPadX = 10, ttPadY = 8, lineH = 16;
      const ttH = ttPadY * 2 + lineH + lines.length * lineH;
      const ttW = 140;
      const ttX = mx + 12 > innerW - ttW ? mx - ttW - 8 : mx + 12;
      const ttY = 10;

      tooltip.attr('transform', `translate(${ttX},${ttY})`);
      tooltipBg.attr('width', ttW).attr('height', ttH);
      tooltipYear.attr('x', ttPadX).attr('y', ttPadY + 11).text(dispYear);

      lines.forEach(({ variable, rawMean, displayY, unit }, i) => {
        const valStr = normalize
          ? `${VARIABLE_META[variable].label.slice(0, 5)}: ${displayY.toFixed(2)}σ (${rawMean.toFixed(1)} ${unit})`
          : `${VARIABLE_META[variable].label.slice(0, 5)}: ${rawMean.toFixed(1)} ${unit}`;
        tooltip.select<SVGTextElement>(`.hover-text-${variable}`)
          .attr('x', ttPadX)
          .attr('y', ttPadY + lineH + (i + 1) * lineH - 2)
          .text(valStr);
      });
    })
    .on('mouseleave', () => {
      crosshairG.style('display', 'none');
    });
}
