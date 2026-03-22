// =============================================================================
// YEAR RANGE SLIDER
// Two-handle range slider for selecting the visible time window.
// Synced with the Zustand yearRange selection state.
// =============================================================================

import { useStore } from '../../store';
import { DATA_START_YEAR, DATA_END_YEAR } from '../../constants/config';

export function YearRangeSlider() {
  const yearRange    = useStore(s => s.yearRange);
  const setYearRange = useStore(s => s.setYearRange);

  const [lo, hi] = yearRange;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ fontSize: 10, color: '#556', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        Year Range
      </div>
      <div style={{ fontSize: 12, color: '#7ab8ff', fontWeight: '600' }}>
        {lo} – {hi}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <label style={{ fontSize: 10, color: '#556' }}>Start: {lo}</label>
        <input
          type="range"
          min={DATA_START_YEAR}
          max={hi - 1}
          value={lo}
          onChange={e => setYearRange([Number(e.target.value), hi])}
          style={{ width: '100%', accentColor: '#4a8fe0' }}
        />
        <label style={{ fontSize: 10, color: '#556' }}>End: {hi}</label>
        <input
          type="range"
          min={lo + 1}
          max={DATA_END_YEAR}
          value={hi}
          onChange={e => setYearRange([lo, Number(e.target.value)])}
          style={{ width: '100%', accentColor: '#4a8fe0' }}
        />
      </div>
    </div>
  );
}
