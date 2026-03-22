// =============================================================================
// PANEL — Generic wrapper for each dashboard panel
// =============================================================================

import { type ReactNode } from 'react';

interface Props {
  title:    string;
  subtitle?: string;
  badge?:   string;
  badgeColor?: string;
  children: ReactNode;
  style?:   React.CSSProperties;
  accentColor?: string;
}

export function Panel({ title, subtitle, badge, badgeColor = '#4a8fe0', children, style, accentColor }: Props) {
  return (
    <div style={{
      display:       'flex',
      flexDirection: 'column',
      background:    'linear-gradient(160deg, #131c2e 0%, #0e1520 100%)',
      border:        `1px solid ${accentColor ? accentColor + '44' : '#1e2d45'}`,
      borderRadius:  10,
      overflow:      'hidden',
      boxShadow:     accentColor
        ? `0 0 0 1px ${accentColor}22, 0 4px 24px rgba(0,0,0,0.4)`
        : '0 4px 24px rgba(0,0,0,0.4)',
      ...style,
    }}>
      {/* Title bar */}
      <div style={{
        padding:      '9px 14px',
        borderBottom: '1px solid #1a2840',
        display:      'flex',
        alignItems:   'center',
        gap:          8,
        flexShrink:   0,
        background:   'linear-gradient(90deg, #0d1828 0%, #111e30 100%)',
        position:     'relative',
      }}>
        {/* Left accent stripe */}
        <div style={{
          position:     'absolute',
          left:         0, top: 0, bottom: 0,
          width:        3,
          borderRadius: '10px 0 0 0',
          background:   accentColor ?? badgeColor ?? '#4a8fe0',
          opacity:      0.7,
        }} />
        <div style={{ flex: 1, paddingLeft: 6 }}>
          <div style={{ fontSize: 11, fontWeight: '700', color: '#d0d8ea', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            {title}
          </div>
          {subtitle && (
            <div style={{ fontSize: 10, color: '#4a6080', marginTop: 2, fontStyle: 'italic' }}>{subtitle}</div>
          )}
        </div>
        {badge && (
          <div style={{
            fontSize:      9,
            fontWeight:    '700',
            padding:       '3px 8px',
            borderRadius:  10,
            background:    `${badgeColor}18`,
            border:        `1px solid ${badgeColor}66`,
            color:         badgeColor,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
          }}>
            {badge}
          </div>
        )}
      </div>

      {/* Content */}
      <div style={{ flex: 1, padding: '10px 12px', overflow: 'hidden', minHeight: 0 }}>
        {children}
      </div>
    </div>
  );
}
