// =============================================================================
// PROGRESSIVE STATUS PANEL
// Explicitly communicates the progressive nature of the system to the user.
//
// This panel is central to the thesis prototype because it makes the
// "progressive visual analytics" concept visible and tangible.
//
// Displays:
//   • Current resolution level (Yearly / Monthly / Daily)
//   • Loading progress bar with completeness percentage
//   • Convergence sparkline (stability metric per chunk)
//   • Pause / Resume button during active loads
//   • Chunk arrival log (last 10 events)
//   • Available refinement actions
//   • Data scope summary (region, year range, variables)
//
// Thesis mapping: "progressive status / guidance panel" requirement.
// =============================================================================

import React, { useRef, useEffect } from 'react';
import * as d3 from 'd3';
import { useStore } from '../../store';
import { VARIABLE_META, REGION_META } from '../../constants/config';
import { GRANULARITY_LABELS } from '../../types';
import type { ClimateVariableId } from '../../types';

interface Props {
  onLoadMonthly:  () => void;
  onLoadDaily:    (variable: ClimateVariableId) => void;
  onReset:        () => void;
  onTogglePause:  () => void;
}

export function ProgressiveStatusPanel({ onLoadMonthly, onLoadDaily, onReset, onTogglePause }: Props) {
  const granularity     = useStore(s => s.granularity);
  const isLoading       = useStore(s => s.isLoading);
  const isPaused        = useStore(s => s.isPaused);
  const completeness    = useStore(s => s.completeness);
  const chunksDelivered = useStore(s => s.chunksDelivered);
  const chunkLog        = useStore(s => s.chunkLog);
  const stabilityHistory = useStore(s => s.stabilityHistory);
  const region          = useStore(s => s.region);
  const variables       = useStore(s => s.variables);
  const yearRange       = useStore(s => s.yearRange);
  const yearly          = useStore(s => s.yearly);
  const monthly         = useStore(s => s.monthly);
  const daily           = useStore(s => s.daily);

  const sparklineRef = useRef<SVGSVGElement>(null);

  const pct = Math.round(completeness * 100);

  // ── Convergence sparkline ──────────────────────────────────────────────────
  useEffect(() => {
    const svg = d3.select(sparklineRef.current);
    const W = 120, H = 30;
    svg.attr('width', W).attr('height', H);
    svg.selectAll('*').remove();

    if (stabilityHistory.length < 2) {
      svg.append('text').attr('x', W / 2).attr('y', H / 2 + 4)
        .attr('text-anchor', 'middle').attr('font-size', 9).attr('fill', '#2a4060')
        .text('awaiting data…');
      return;
    }

    const xScale = d3.scaleLinear().domain([0, stabilityHistory.length - 1]).range([2, W - 2]);
    const yMax   = d3.max(stabilityHistory) || 1;
    const yScale = d3.scaleLinear().domain([0, yMax]).range([H - 2, 4]);

    const line = d3.line<number>()
      .x((_, i) => xScale(i))
      .y(d => yScale(d))
      .curve(d3.curveCatmullRom);

    // Area fill
    const area = d3.area<number>()
      .x((_, i) => xScale(i))
      .y0(H - 2)
      .y1(d => yScale(d))
      .curve(d3.curveCatmullRom);

    svg.append('path')
      .datum(stabilityHistory)
      .attr('d', area)
      .attr('fill', '#5cb87a').attr('opacity', 0.12);

    svg.append('path')
      .datum(stabilityHistory)
      .attr('d', line)
      .attr('fill', 'none')
      .attr('stroke', '#5cb87a')
      .attr('stroke-width', 1.5)
      .attr('opacity', 0.8);

    // Last value dot
    const last = stabilityHistory[stabilityHistory.length - 1];
    svg.append('circle')
      .attr('cx', xScale(stabilityHistory.length - 1))
      .attr('cy', yScale(last))
      .attr('r', 2.5)
      .attr('fill', '#5cb87a');
  }, [stabilityHistory]);

  // ── Granularity step indicators ───────────────────────────────────────────
  const steps: Array<{ key: typeof granularity; label: string }> = [
    { key: 'yearly',  label: 'Overview' },
    { key: 'monthly', label: 'Monthly' },
    { key: 'daily',   label: 'Daily' },
  ];
  const stepIdx = steps.findIndex(s => s.key === granularity);

  return (
    <div style={{
      height: '100%', display: 'flex', flexDirection: 'column', gap: 10,
      fontSize: 12, color: '#ccc', overflow: 'hidden',
    }}>
      {/* ── Resolution ladder ──────────────────────────────────────────── */}
      <div>
        <div style={{ color: '#778', marginBottom: 6, textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.08em' }}>
          Resolution Level
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {steps.map((step, i) => {
            const isActive = step.key === granularity;
            const isPast   = i < stepIdx;
            return (
              <React.Fragment key={step.key}>
                <div style={{
                  padding: '3px 10px', borderRadius: 12, fontSize: 11,
                  fontWeight: isActive ? '700' : '400',
                  background: isActive ? '#2a4a7a' : isPast ? '#1e3a2a' : '#1e2530',
                  border: `1px solid ${isActive ? '#4a8fe0' : isPast ? '#3a6a4a' : '#334'}`,
                  color: isActive ? '#7ab8ff' : isPast ? '#5cb87a' : '#556',
                }}>
                  {isPast && '✓ '}{step.label}
                </div>
                {i < steps.length - 1 && (
                  <div style={{ color: '#334', fontSize: 14 }}>→</div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* ── Progress bar + Pause button ─────────────────────────────────── */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ color: '#778', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            {isPaused ? 'Paused' : isLoading ? 'Loading…' : 'Data Loaded'}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: isPaused ? '#e0a04a' : isLoading ? '#e0a04a' : '#5cb87a', fontWeight: '600' }}>
              {pct}%
            </span>
            {(isLoading || isPaused) && (
              <button
                onClick={onTogglePause}
                style={{
                  padding: '2px 8px', fontSize: 10, borderRadius: 4,
                  background: isPaused ? 'rgba(92,184,122,0.15)' : 'rgba(224,160,74,0.15)',
                  border: `1px solid ${isPaused ? '#5cb87a' : '#e0a04a'}`,
                  color: isPaused ? '#5cb87a' : '#e0a04a',
                  cursor: 'pointer', fontWeight: '600',
                }}
              >
                {isPaused ? '▶ Resume' : '⏸ Pause'}
              </button>
            )}
          </div>
        </div>
        <div style={{ height: 6, background: '#1e2530', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{
            height: '100%', width: `${pct}%`,
            background: isPaused
              ? 'linear-gradient(90deg, #e0a04a, #c07030)'
              : isLoading
                ? 'linear-gradient(90deg, #e0a04a, #e07030)'
                : 'linear-gradient(90deg, #4ab870, #3a9858)',
            borderRadius: 3, transition: 'width 0.4s ease',
          }} />
        </div>
        <div style={{ color: '#445', fontSize: 10, marginTop: 3 }}>
          {chunksDelivered} chunk{chunksDelivered !== 1 ? 's' : ''} delivered
          {' · '}{yearly.length + monthly.length + daily.length} records total
        </div>
      </div>

      {/* ── Convergence sparkline ────────────────────────────────────────── */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <span style={{ color: '#445', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Convergence
          </span>
          <span style={{ color: '#2a5040', fontSize: 9 }}>
            Δ mean per chunk
          </span>
        </div>
        <div style={{ background: '#0d1820', borderRadius: 4, padding: '4px 6px', display: 'inline-block' }}>
          <svg ref={sparklineRef} />
        </div>
      </div>

      {/* ── Scope summary ────────────────────────────────────────────────── */}
      <div style={{ background: '#141c28', borderRadius: 6, padding: '8px 10px', fontSize: 11 }}>
        <div style={{ color: '#556', marginBottom: 4, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Current Scope
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: '3px 0' }}>
          <span style={{ color: '#556' }}>Region</span>
          <span style={{ color: '#9ab' }}>{REGION_META[region].label}</span>
          <span style={{ color: '#556' }}>Period</span>
          <span style={{ color: '#9ab' }}>{yearRange[0]} – {yearRange[1]}</span>
          <span style={{ color: '#556' }}>Variables</span>
          <span style={{ color: '#9ab' }}>
            {variables.map(v => VARIABLE_META[v].label).join(', ')}
          </span>
          <span style={{ color: '#556' }}>Mode</span>
          <span style={{ color: '#7ab8ff' }}>{GRANULARITY_LABELS[granularity]}</span>
        </div>
      </div>

      {/* ── Refinement actions ──────────────────────────────────────────── */}
      {!isLoading && !isPaused && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ color: '#556', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>
            Progressive Refinement
          </div>
          {granularity === 'yearly' && (
            <ActionButton
              label="→ Load Monthly Detail"
              desc="Refine to monthly resolution for selected region"
              color="#4a8fe0"
              onClick={onLoadMonthly}
            />
          )}
          {granularity === 'monthly' && (
            <ActionButton
              label="→ Load Daily Resolution"
              desc={`Load daily data for ${VARIABLE_META[variables[0]].label}`}
              color="#a770d0"
              onClick={() => onLoadDaily(variables[0])}
            />
          )}
          {granularity === 'daily' && (
            <div style={{ color: '#5cb87a', fontSize: 11 }}>
              ✓ Maximum resolution reached
            </div>
          )}
          <ActionButton
            label="↩ Reset to Overview"
            desc="Return to yearly overview level"
            color="#556"
            onClick={onReset}
          />
        </div>
      )}

      {/* ── Chunk arrival log ────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
        <div style={{ color: '#445', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
          Chunk Log
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {chunkLog.length === 0 && (
            <div style={{ color: '#334', fontSize: 11, fontStyle: 'italic' }}>No chunks yet…</div>
          )}
          {chunkLog.map(chunk => (
            <div key={chunk.id} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '2px 6px', borderRadius: 3,
              background: '#141c28', fontSize: 10,
            }}>
              <span style={{
                width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                background: chunk.isLast ? '#5cb87a' : '#e0a04a',
              }} />
              <span style={{ color: '#778', fontFamily: 'monospace', minWidth: 50 }}>
                {chunk.granularity.slice(0, 2).toUpperCase()}
              </span>
              <span style={{ color: '#556' }}>
                {Math.round(chunk.completeness * 100)}%
              </span>
              <span style={{ color: '#445', flex: 1 }}>
                {(chunk.records as unknown[]).length} records
              </span>
              {chunk.isLast && (
                <span style={{ color: '#5cb87a', fontSize: 9 }}>DONE</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ActionButton({ label, desc, color, onClick }: {
  label: string; desc: string; color: string; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        background: 'transparent',
        border: `1px solid ${color}`,
        borderRadius: 5,
        color,
        padding: '5px 10px',
        textAlign: 'left',
        cursor: 'pointer',
        fontSize: 11,
        transition: 'background 0.15s',
      }}
      onMouseOver={e => (e.currentTarget.style.background = `${color}22`)}
      onMouseOut={e  => (e.currentTarget.style.background = 'transparent')}
    >
      <div style={{ fontWeight: '600' }}>{label}</div>
      <div style={{ fontSize: 10, opacity: 0.7, marginTop: 1 }}>{desc}</div>
    </button>
  );
}
