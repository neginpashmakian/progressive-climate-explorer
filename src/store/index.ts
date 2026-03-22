// =============================================================================
// ZUSTAND STORE — Single source of truth for the entire application
//
// Slice overview:
//   data        — climate records at each granularity level
//   selection   — active region, variables, year range
//   progressive — loading state and chunk arrival log
//   ui          — tooltip, active panel, speed setting
//
// Zustand is used with the "slice" pattern so each concern stays modular
// while the final store is accessed via a single useStore() hook.
// =============================================================================

import { create } from 'zustand';
import type {
  Granularity, YearlyRecord, MonthlyRecord, DailyRecord,
  RegionId, ClimateVariableId, ProgressiveChunk, YearRange,
} from '../types';
import { DATA_START_YEAR, DATA_END_YEAR } from '../constants/config';

// ─── Slice types ──────────────────────────────────────────────────────────────

export interface DataState {
  yearly:  YearlyRecord[];
  monthly: MonthlyRecord[];
  daily:   DailyRecord[];
}

export interface SelectionState {
  region:        RegionId;
  variables:     ClimateVariableId[];  // which variables are currently shown
  yearRange:     YearRange;            // [startYear, endYear] brush
  granularity:   Granularity;
}

export interface ProgressiveState {
  isLoading:        boolean;
  isPaused:         boolean;
  completeness:     number;      // 0–1 for current granularity
  chunksDelivered:  number;
  chunkLog:         ProgressiveChunk[];  // last 20 chunk events for the status panel
  stabilityHistory: number[];            // mean-abs-change per chunk (convergence metric)
}

export interface UIState {
  speed: 'slow' | 'normal' | 'fast';
  tooltipData: null | { x: number; y: number; content: string };
}

// ─── Actions ──────────────────────────────────────────────────────────────────

export interface DataActions {
  appendChunk: (chunk: ProgressiveChunk) => void;
  resetData:   () => void;
}

export interface SelectionActions {
  setRegion:      (r: RegionId) => void;
  setVariables:   (v: ClimateVariableId[]) => void;
  setYearRange:   (r: YearRange) => void;
  setGranularity: (g: Granularity) => void;
}

export interface ProgressiveActions {
  startLoading:  () => void;
  finishLoading: () => void;
  togglePause:   () => void;
}

export interface UIActions {
  setSpeed:       (s: UIState['speed']) => void;
  setTooltip:     (d: UIState['tooltipData']) => void;
}

// ─── Combined store type ──────────────────────────────────────────────────────

export type Store =
  DataState & DataActions &
  SelectionState & SelectionActions &
  ProgressiveState & ProgressiveActions &
  UIState & UIActions;

// ─── Store implementation ─────────────────────────────────────────────────────

export const useStore = create<Store>((set) => ({
  // ── Data ─────────────────────────────────────────────────────────────────
  yearly:  [],
  monthly: [],
  daily:   [],

  /**
   * appendChunk: merges an incoming progressive chunk into the appropriate
   * data array.  Uses spread + concat so React detects the reference change
   * and re-renders subscribed components.
   *
   * Also tracks a stabilityHistory: the mean-absolute-change in the chunk's
   * average value relative to the existing dataset. As more chunks arrive the
   * deltas shrink → convergence toward stable estimates.
   */
  appendChunk: (chunk) => {
    set(state => {
      const newChunkLog = [chunk, ...state.chunkLog].slice(0, 20);

      // ── Convergence / stability metric ───────────────────────────────────
      const chunkVals = (chunk.records as { mean: number }[]).map(r => r.mean);
      const chunkAvg  = chunkVals.reduce((s, v) => s + v, 0) / (chunkVals.length || 1);

      let existingVals: { mean: number }[] = [];
      if (chunk.granularity === 'yearly')       existingVals = state.yearly;
      else if (chunk.granularity === 'monthly') existingVals = state.monthly;
      else                                      existingVals = state.daily;

      let stabilityDelta = 0;
      if (existingVals.length > 0) {
        const existingAvg = existingVals.reduce((s, r) => s + r.mean, 0) / existingVals.length;
        stabilityDelta    = Math.abs(chunkAvg - existingAvg);
      }
      const newStabilityHistory = [...state.stabilityHistory, stabilityDelta].slice(-30);

      switch (chunk.granularity) {
        case 'yearly':
          return {
            yearly:           [...state.yearly,  ...(chunk.records as YearlyRecord[])],
            completeness:     chunk.completeness,
            chunksDelivered:  state.chunksDelivered + 1,
            isLoading:        !chunk.isLast,
            chunkLog:         newChunkLog,
            stabilityHistory: newStabilityHistory,
          };
        case 'monthly':
          return {
            monthly:          [...state.monthly, ...(chunk.records as MonthlyRecord[])],
            completeness:     chunk.completeness,
            chunksDelivered:  state.chunksDelivered + 1,
            isLoading:        !chunk.isLast,
            chunkLog:         newChunkLog,
            stabilityHistory: newStabilityHistory,
          };
        case 'daily':
          return {
            daily:            [...state.daily,   ...(chunk.records as DailyRecord[])],
            completeness:     chunk.completeness,
            chunksDelivered:  state.chunksDelivered + 1,
            isLoading:        !chunk.isLast,
            chunkLog:         newChunkLog,
            stabilityHistory: newStabilityHistory,
          };
      }
    });
  },

  resetData: () => set({ yearly: [], monthly: [], daily: [] }),

  // ── Selection ─────────────────────────────────────────────────────────────
  region:      'europe',
  variables:   ['temperature', 'precipitation', 'humidity'],
  yearRange:   [DATA_START_YEAR, DATA_END_YEAR],
  granularity: 'yearly',

  setRegion:      (region)      => set({ region, daily: [], monthly: [], granularity: 'yearly' }),
  setVariables:   (variables)   => set({ variables }),
  setYearRange:   (yearRange)   => set({ yearRange }),
  setGranularity: (granularity) => set({ granularity }),

  // ── Progressive ───────────────────────────────────────────────────────────
  isLoading:        false,
  isPaused:         false,
  completeness:     0,
  chunksDelivered:  0,
  chunkLog:         [],
  stabilityHistory: [],

  startLoading:  () => set({
    isLoading: true, isPaused: false, completeness: 0, chunksDelivered: 0,
    yearly: [], monthly: [], daily: [], stabilityHistory: [],
  }),
  finishLoading: () => set({ isLoading: false, completeness: 1 }),
  togglePause:   () => set(s => ({ isPaused: !s.isPaused })),

  // ── UI ────────────────────────────────────────────────────────────────────
  speed:       'normal',
  tooltipData: null,

  setSpeed:   (speed)       => set({ speed }),
  setTooltip: (tooltipData) => set({ tooltipData }),
}));
