// =============================================================================
// REGION SELECTOR PANEL
// =============================================================================

import { useStore } from '../../store';
import { ALL_REGIONS, REGION_META } from '../../constants/config';
import type { RegionId } from '../../types';

interface Props {
  onRegionSelect: (region: RegionId) => void;
  era5Regions?: RegionId[];
}

const REGION_LAYOUT: Record<RegionId, { x: number; y: number; w: number; h: number }> = {
  north_america: { x: 20,  y: 20,  w: 100, h: 80  },
  south_america: { x: 60,  y: 115, w: 70,  h: 75  },
  europe:        { x: 180, y: 15,  w: 70,  h: 60  },
  africa:        { x: 175, y: 90,  w: 80,  h: 90  },
  asia:          { x: 255, y: 15,  w: 110, h: 90  },
  australia:     { x: 300, y: 120, w: 80,  h: 60  },
};

const CANVAS_W = 400;
const CANVAS_H = 200;

export function RegionSelectorPanel({ onRegionSelect, era5Regions = [] }: Props) {
  const activeRegion = useStore(s => s.region);
  const setRegion    = useStore(s => s.setRegion);

  const handleClick = (region: RegionId) => {
    setRegion(region);
    onRegionSelect(region);
  };

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* SVG map */}
      <svg
        viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ flex: 1, maxHeight: 180 }}
      >
        {/* Ocean background with subtle grid */}
        <defs>
          <linearGradient id="ocean-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#141e30" />
            <stop offset="100%" stopColor="#0e1624" />
          </linearGradient>
          <pattern id="ocean-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#ffffff" strokeOpacity="0.03" strokeWidth="0.5"/>
          </pattern>
        </defs>
        <rect width={CANVAS_W} height={CANVAS_H} fill="url(#ocean-grad)" rx={8} />
        <rect width={CANVAS_W} height={CANVAS_H} fill="url(#ocean-grid)" rx={8} />

        {ALL_REGIONS.map(region => {
          const { x, y, w, h } = REGION_LAYOUT[region];
          const isActive  = region === activeRegion;
          const hasEra5   = era5Regions.includes(region);
          const meta      = REGION_META[region];

          const fillColor  = isActive ? '#2a4a8a' : hasEra5 ? '#1e3550' : '#1e2a3a';
          const strokeColor = isActive ? '#6aacf0' : hasEra5 ? '#3a6a90' : '#2a3a4a';

          return (
            <g key={region} onClick={() => handleClick(region)} style={{ cursor: 'pointer' }}>
              <rect
                x={x} y={y} width={w} height={h}
                rx={5}
                fill={fillColor}
                stroke={strokeColor}
                strokeWidth={isActive ? 2 : 1}
                opacity={isActive ? 1 : 0.9}
              />
              {/* ERA5 indicator dot */}
              {hasEra5 && (
                <circle
                  cx={x + w - 8} cy={y + 8} r={4}
                  fill="#4ab870"
                  stroke="#0e1624"
                  strokeWidth={1}
                />
              )}
              <text
                x={x + w / 2}
                y={y + h / 2 - (isActive ? 6 : 0)}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={w > 80 ? 10 : 9}
                fontWeight={isActive ? '700' : '500'}
                fill={isActive ? '#c8e0ff' : '#7a9ab8'}
              >
                {meta.label}
              </text>
              {isActive && (
                <text
                  x={x + w / 2}
                  y={y + h / 2 + 10}
                  textAnchor="middle"
                  fontSize={8}
                  fill="#5aacee"
                  fontWeight="600"
                >
                  {hasEra5 ? '★ ERA5 data' : `${(meta.gridCells / 1000).toFixed(0)}k cells`}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* ERA5 legend */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 9, color: '#4a6080', paddingLeft: 2 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#4ab870', display: 'inline-block' }} />
          ERA5 cached
        </span>
        <span style={{ color: '#2a3a4a' }}>·</span>
        <span>Click region → monthly refinement</span>
      </div>

      {/* Region buttons */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 6px' }}>
        {ALL_REGIONS.map(region => {
          const isActive = region === activeRegion;
          const hasEra5  = era5Regions.includes(region);
          return (
            <button
              key={region}
              onClick={() => handleClick(region)}
              style={{
                background:   isActive ? 'rgba(74,143,224,0.18)' : 'transparent',
                border:       `1px solid ${isActive ? '#4a8fe0' : '#2a3a4a'}`,
                borderRadius: 5,
                color:        isActive ? '#7ab8ff' : '#5a7090',
                fontSize:     10,
                padding:      '3px 8px',
                cursor:       'pointer',
                display:      'flex',
                alignItems:   'center',
                gap:          4,
                transition:   'all 0.15s',
                fontWeight:   isActive ? '600' : '400',
              }}
            >
              {hasEra5 && <span style={{ color: '#4ab870', fontSize: 8 }}>●</span>}
              {REGION_META[region].label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
