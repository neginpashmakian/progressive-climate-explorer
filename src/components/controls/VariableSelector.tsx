// =============================================================================
// VARIABLE SELECTOR
// Multi-checkbox selector for the five climate variables.
// Updates the Zustand selection slice when the user toggles a variable.
// =============================================================================

import { useStore } from '../../store';
import { ALL_VARIABLES, VARIABLE_META } from '../../constants/config';
import type { ClimateVariableId } from '../../types';

export function VariableSelector() {
  const variables    = useStore(s => s.variables);
  const setVariables = useStore(s => s.setVariables);

  const toggle = (v: ClimateVariableId) => {
    if (variables.includes(v)) {
      // Always keep at least one variable selected
      if (variables.length === 1) return;
      setVariables(variables.filter(x => x !== v));
    } else {
      setVariables([...variables, v]);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div style={{ fontSize: 10, color: '#556', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>
        Variables
      </div>
      {ALL_VARIABLES.map(v => {
        const meta      = VARIABLE_META[v];
        const isChecked = variables.includes(v);
        return (
          <label
            key={v}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              cursor: 'pointer', fontSize: 12, color: isChecked ? '#ccc' : '#556',
              transition: 'color 0.2s',
            }}
          >
            <div style={{
              width: 14, height: 14, borderRadius: 3,
              border: `2px solid ${meta.color}`,
              background: isChecked ? meta.color : 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0, transition: 'background 0.15s',
            }}>
              {isChecked && (
                <svg width="8" height="8" viewBox="0 0 8 8">
                  <path d="M1 4l2 2 4-4" stroke="#fff" strokeWidth="1.5" fill="none" strokeLinecap="round" />
                </svg>
              )}
            </div>
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => toggle(v)}
              style={{ display: 'none' }}
            />
            <span>{meta.label}</span>
            <span style={{ color: '#445', fontSize: 10, marginLeft: 'auto' }}>{meta.unit}</span>
          </label>
        );
      })}
    </div>
  );
}
