// =============================================================================
// APP — Root component, dashboard layout and progressive loader orchestration
// =============================================================================

import { useStore } from './store';
import { useState, useEffect, useRef } from 'react';
import { useProgressiveLoader } from './hooks/useProgressiveLoader';

// Panels
import { TemporalTrendPanel }      from './components/panels/TemporalTrendPanel';
import { RegionSelectorPanel }     from './components/panels/RegionSelectorPanel';
import { VariableComparisonPanel } from './components/panels/VariableComparisonPanel';
import { CorrelationHeatmapPanel } from './components/panels/CorrelationHeatmapPanel';
import { ProgressiveStatusPanel }  from './components/panels/ProgressiveStatusPanel';

// Controls
import { VariableSelector } from './components/controls/VariableSelector';
import { YearRangeSlider }  from './components/controls/YearRangeSlider';

// Layout
import { Panel } from './components/layout/Panel';

// Types & constants
import type { RegionId } from './types';
import { GRANULARITY_LABELS } from './types';
import { VARIABLE_META } from './constants/config';

export default function App() {
  const granularity = useStore(s => s.granularity);
  const isLoading   = useStore(s => s.isLoading);
  const variables   = useStore(s => s.variables);
  const speed       = useStore(s => s.speed);
  const setSpeed    = useStore(s => s.setSpeed);

  const { loadMonthly, loadDaily, reset, togglePause, dataSource, backendStatus } = useProgressiveLoader();

  // Toast notification when ERA5 data becomes available
  const [toast, setToast] = useState<string | null>(null);
  const prevDataSource = useRef<string>('detecting');
  useEffect(() => {
    if (prevDataSource.current !== 'backend' && dataSource === 'backend') {
      setToast('ERA5 real data now active — streaming real climate data!');
      setTimeout(() => setToast(null), 6000);
    }
    prevDataSource.current = dataSource;
  }, [dataSource]);

  const handleRegionSelect = (_region: RegionId) => {
    loadMonthly();
  };

  const badgeColor = isLoading ? '#e0a04a' : granularity === 'daily' ? '#a770d0' : granularity === 'monthly' ? '#4a8fe0' : '#5cb87a';
  const badge      = isLoading ? 'Loading…' : GRANULARITY_LABELS[granularity];

  const speedOptions: Array<{ key: typeof speed; label: string }> = [
    { key: 'slow',   label: 'Slow'   },
    { key: 'normal', label: 'Normal' },
    { key: 'fast',   label: 'Fast'   },
  ];

  const era5Regions = (backendStatus?.readyRegions ?? []) as RegionId[];

  const dsColor  = dataSource === 'backend' ? '#4ab870' : dataSource === 'detecting' ? '#e0c04a' : '#4a8fe0';
  const dsLabel  = dataSource === 'backend' ? 'ERA5 Real Data' : dataSource === 'detecting' ? 'Detecting…' : 'Synthetic Data';
  const dsBg     = dataSource === 'backend' ? '#0f2018' : dataSource === 'detecting' ? '#1a1a0e' : '#0e1520';

  return (
    <div style={{
      display:    'flex',
      height:     '100vh',
      background: 'linear-gradient(135deg, #090e18 0%, #0b1020 100%)',
      color:      '#c0c8d8',
      fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
      overflow:   'hidden',
      fontSize:   14,
    }}>
      {/* ── Toast ────────────────────────────────────────────────────── */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 28, left: '50%', transform: 'translateX(-50%)',
          background: 'linear-gradient(135deg, #0f2a1a, #152e20)',
          border: '1px solid #4ab870', borderRadius: 10,
          padding: '12px 22px', color: '#4ab870', fontSize: 13, fontWeight: '600',
          zIndex: 9999, boxShadow: '0 8px 32px rgba(0,0,0,0.6), 0 0 0 1px #4ab87033',
          display: 'flex', alignItems: 'center', gap: 10,
          animation: 'slideUp 0.3s ease',
        }}>
          <span style={{
            width: 22, height: 22, borderRadius: '50%', background: '#4ab87022',
            border: '1px solid #4ab870', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 12,
          }}>✓</span>
          {toast}
        </div>
      )}

      {/* ── Left Sidebar ─────────────────────────────────────────────── */}
      <aside style={{
        width:         230,
        flexShrink:    0,
        display:       'flex',
        flexDirection: 'column',
        background:    'linear-gradient(180deg, #080d18 0%, #0a0f1c 100%)',
        borderRight:   '1px solid #141e30',
        padding:       '0',
        gap:           0,
        overflowY:     'auto',
      }}>
        {/* Brand header */}
        <div style={{
          padding: '16px 16px 12px',
          background: 'linear-gradient(180deg, #0c1428 0%, #080d18 100%)',
          borderBottom: '1px solid #141e30',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <div style={{
              width: 28, height: 28, borderRadius: 7,
              background: 'linear-gradient(135deg, #2a5aaa, #1a3a7a)',
              border: '1px solid #3a6ad0',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 14, flexShrink: 0,
            }}>
              ◈
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: '800', color: '#90c0ff', letterSpacing: '0.02em' }}>
                Progressive Climate
              </div>
              <div style={{ fontSize: 9, color: '#3a5070', fontWeight: '500' }}>
                Visual Analytics Explorer
              </div>
            </div>
          </div>
          <div style={{
            fontSize: 9, color: '#2a3a50', lineHeight: 1.6,
            padding: '6px 8px', background: '#060b14', borderRadius: 5,
            border: '1px solid #111e2e',
          }}>
            Thesis: Comparative Analysis of Temporal Trends in Multivariate Data Ensembles
          </div>
        </div>

        {/* Controls */}
        <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 16, flex: 1 }}>

          {/* Variable selector */}
          <VariableSelector />

          {/* Year range */}
          <YearRangeSlider />

          {/* Stream speed */}
          <div>
            <div style={{ fontSize: 9, color: '#3a5070', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6, fontWeight: '600' }}>
              Stream Speed
            </div>
            <div style={{ display: 'flex', gap: 3 }}>
              {speedOptions.map(o => (
                <button key={o.key} onClick={() => setSpeed(o.key)} style={{
                  flex: 1, padding: '4px 0', fontSize: 10,
                  background:   speed === o.key ? 'rgba(74,143,224,0.2)' : 'transparent',
                  border:       `1px solid ${speed === o.key ? '#3a7ad0' : '#1a2535'}`,
                  color:        speed === o.key ? '#7ab8ff' : '#3a5070',
                  borderRadius: 5, cursor: 'pointer', fontWeight: speed === o.key ? '600' : '400',
                  transition: 'all 0.15s',
                }}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {/* Colour legend */}
          <div>
            <div style={{ fontSize: 9, color: '#3a5070', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 7, fontWeight: '600' }}>
              Variables
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {variables.map(v => (
                <div key={v} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{
                    width: 12, height: 3, borderRadius: 2,
                    background: VARIABLE_META[v].color, flexShrink: 0,
                  }} />
                  <span style={{ fontSize: 11, color: '#7a9ab8', flex: 1 }}>
                    {VARIABLE_META[v].label}
                  </span>
                  <span style={{ fontSize: 10, color: '#2a3a50', fontFamily: 'monospace' }}>
                    {VARIABLE_META[v].unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{
          padding: '10px 14px',
          borderTop: '1px solid #111e2e',
          display: 'flex', flexDirection: 'column', gap: 6,
        }}>
          {/* Stack tech */}
          <div style={{ fontSize: 9, color: '#2a3a50', lineHeight: 1.8 }}>
            1990–2023 · 6 regions · 5 variables<br />
            React · TypeScript · D3.js · FastAPI
          </div>

          {/* Data source badge */}
          <div style={{
            padding: '7px 10px', borderRadius: 7,
            border: `1px solid ${dsColor}33`,
            background: dsBg,
            display: 'flex', flexDirection: 'column', gap: 3,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{
                width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
                background: dsColor,
                boxShadow: `0 0 6px ${dsColor}88`,
              }} />
              <span style={{ color: dsColor, fontWeight: '700', fontSize: 10 }}>
                {dsLabel}
              </span>
            </div>
            <div style={{ color: '#2a3a50', fontSize: 9, lineHeight: 1.4 }}>
              {backendStatus?.message ?? 'Checking backend…'}
            </div>
          </div>
        </div>
      </aside>

      {/* ── Main Dashboard Grid ───────────────────────────────────────── */}
      <main style={{
        flex:    1,
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 268px',
        gridTemplateRows:    '1.6fr 1fr 260px',
        gap:     6,
        padding: 6,
        minWidth: 0,
        overflow: 'hidden',
      }}>
        {/* A — Temporal Trend */}
        <Panel
          title="Temporal Trend Overview"
          subtitle="Multi-variable climate trends — coarse-to-fine progressive refinement"
          badge={badge}
          badgeColor={badgeColor}
          accentColor={badgeColor}
          style={{ gridColumn: '1 / 3', gridRow: '1 / 3' }}
        >
          <TemporalTrendPanel />
        </Panel>

        {/* B — Region Selector */}
        <Panel
          title="Region Selector"
          subtitle="Click region to trigger monthly refinement"
          accentColor="#4a8fe0"
          style={{ gridColumn: '3', gridRow: '1' }}
        >
          <RegionSelectorPanel onRegionSelect={handleRegionSelect} era5Regions={era5Regions} />
        </Panel>

        {/* F — Progressive Status */}
        <Panel
          title="Progressive Status"
          subtitle="Resolution level · loading state · chunk log"
          accentColor="#5cb87a"
          style={{ gridColumn: '3', gridRow: '2 / 4' }}
        >
          <ProgressiveStatusPanel
            onLoadMonthly={loadMonthly}
            onLoadDaily={loadDaily}
            onReset={reset}
            onTogglePause={togglePause}
          />
        </Panel>

        {/* C — Variable Comparison */}
        <Panel
          title="Variable Comparison"
          subtitle="Regional means across all regions"
          accentColor="#e07040"
          style={{ gridColumn: '1', gridRow: '3' }}
        >
          <VariableComparisonPanel />
        </Panel>

        {/* D — Correlation Heatmap */}
        <Panel
          title="Correlation Matrix"
          subtitle="Pearson r between variables for active region"
          accentColor="#a770d0"
          style={{ gridColumn: '2', gridRow: '3' }}
        >
          <CorrelationHeatmapPanel />
        </Panel>
      </main>
    </div>
  );
}
