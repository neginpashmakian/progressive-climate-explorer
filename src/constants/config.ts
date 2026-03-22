// =============================================================================
// CONSTANTS — All configuration values in one place
// Changing values here propagates automatically through the whole system.
// =============================================================================

import type { ClimateVariableId, RegionId, Granularity } from '../types';

// ─── Temporal extents ────────────────────────────────────────────────────────

/** First year of synthetic dataset */
export const DATA_START_YEAR = 1990;
/** Last year of synthetic dataset */
export const DATA_END_YEAR   = 2023;
/** Baseline period used to compute climatological anomalies */
export const BASELINE_START  = 1990;
export const BASELINE_END    = 2020;

// ─── Granularity ordering ────────────────────────────────────────────────────

/** Coarsest → finest for the progressive refinement ladder */
export const GRANULARITY_ORDER: Granularity[] = ['yearly', 'monthly', 'daily'];

// ─── Progressive scheduler ───────────────────────────────────────────────────

/**
 * Simulated inter-chunk delivery delay (ms) at each granularity level.
 * Lower = faster "streaming" of refined data to the UI.
 */
export const CHUNK_INTERVAL_MS: Record<Granularity, number> = {
  yearly:  200,   // overview arrives very fast
  monthly: 400,   // monthly chunks trickle in
  daily:   600,   // daily data is the "expensive" retrieval
};

/** Number of data chunks the scheduler splits data into per granularity */
export const CHUNK_COUNT: Record<Granularity, number> = {
  yearly:  2,
  monthly: 4,
  daily:   8,
};

// ─── Variable metadata ───────────────────────────────────────────────────────

export interface VariableMeta {
  id: ClimateVariableId;
  label: string;
  unit: string;
  color: string;
  range: [number, number];  // plausible global [min, max]
  baselineMean: number;     // global mean used for anomaly computation
}

export const VARIABLE_META: Record<ClimateVariableId, VariableMeta> = {
  temperature: {
    id:           'temperature',
    label:        'Temperature',
    unit:         '°C',
    color:        '#e05c4a',
    range:        [-20, 45],
    baselineMean: 14.5,
  },
  precipitation: {
    id:           'precipitation',
    label:        'Precipitation',
    unit:         'mm/day',
    color:        '#4a8fe0',
    range:        [0, 20],
    baselineMean: 2.5,
  },
  humidity: {
    id:           'humidity',
    label:        'Humidity',
    unit:         '%',
    color:        '#5bc0a0',
    range:        [10, 95],
    baselineMean: 65,
  },
  wind_speed: {
    id:           'wind_speed',
    label:        'Wind Speed',
    unit:         'm/s',
    color:        '#a770d0',
    range:        [0, 25],
    baselineMean: 6.5,
  },
  pressure: {
    id:           'pressure',
    label:        'Pressure',
    unit:         'hPa',
    color:        '#d0a030',
    range:        [970, 1040],
    baselineMean: 1013,
  },
};

export const ALL_VARIABLES: ClimateVariableId[] = Object.keys(VARIABLE_META) as ClimateVariableId[];

// ─── Region metadata ─────────────────────────────────────────────────────────

export interface RegionMeta {
  id: RegionId;
  label: string;
  /**
   * Temperature offset from global mean (makes each region feel distinct).
   * Also affects precipitation, humidity biases.
   */
  tempOffset: number;
  precipScale: number;
  humidOffset: number;
  /** Approximate grid cells in ERA5 (used for info display) */
  gridCells: number;
}

export const REGION_META: Record<RegionId, RegionMeta> = {
  europe: {
    id:          'europe',
    label:       'Europe',
    tempOffset:  -2,
    precipScale: 1.1,
    humidOffset: 5,
    gridCells:   12_800,
  },
  north_america: {
    id:          'north_america',
    label:       'North America',
    tempOffset:  -1,
    precipScale: 0.9,
    humidOffset: -5,
    gridCells:   19_600,
  },
  south_america: {
    id:          'south_america',
    label:       'South America',
    tempOffset:  8,
    precipScale: 1.8,
    humidOffset: 15,
    gridCells:   17_200,
  },
  asia: {
    id:          'asia',
    label:       'Asia',
    tempOffset:  1,
    precipScale: 1.3,
    humidOffset: 8,
    gridCells:   44_100,
  },
  africa: {
    id:          'africa',
    label:       'Africa',
    tempOffset:  10,
    precipScale: 0.7,
    humidOffset: -10,
    gridCells:   30_400,
  },
  australia: {
    id:          'australia',
    label:       'Australia',
    tempOffset:  5,
    precipScale: 0.5,
    humidOffset: -15,
    gridCells:   7_700,
  },
};

export const ALL_REGIONS: RegionId[] = Object.keys(REGION_META) as RegionId[];

// ─── Chart defaults ───────────────────────────────────────────────────────────

export const DEFAULT_MARGIN = { top: 24, right: 32, bottom: 40, left: 56 };
export const TRANSITION_DURATION_MS = 600;
export const FAST_TRANSITION_MS     = 200;
