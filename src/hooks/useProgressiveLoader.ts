// =============================================================================
// useProgressiveLoader — Progressive data loading with auto backend detection
//
// Strategy:
//   1. On mount, call GET /health to check if the backend is running.
//   2. If backend is online AND has data cached → use real ERA5 SSE streams.
//   3. If backend is offline or has no data → fall back to synthetic generators.
//
// Both paths produce identical ProgressiveChunk objects and dispatch them to
// the same Zustand store, so all visualisations work identically regardless
// of data source.
//
// Thesis mapping: implements the "progressive data access layer" with both
// a real ERA5 retrieval path and a synthetic simulation fallback.
// =============================================================================

import { useRef, useCallback, useEffect, useState } from 'react';
import { useStore } from '../store';
import type { ProgressiveChunk, ClimateVariableId } from '../types';

// Real API
import {
  checkBackendHealth,
  openSSEStream,
  buildYearlyURL,
  buildMonthlyURL,
  buildDailyURL,
  type BackendStatus,
} from '../api/client';

// Synthetic fallback
import { ProgressiveScheduler } from '../progressive/scheduler';
import { generateYearlyRecords }  from '../data/generators/yearlyGenerator';
import { generateMonthlyRecords } from '../data/generators/monthlyGenerator';
import { generateDailyRecords }   from '../data/generators/dailyGenerator';

// Synthetic datasets are generated once at module level (deterministic, cheap)
const SYNTH_YEARLY  = generateYearlyRecords();
const SYNTH_MONTHLY = generateMonthlyRecords(SYNTH_YEARLY);

export interface LoaderInfo {
  backendStatus: BackendStatus | null;
  dataSource:    'backend' | 'synthetic' | 'detecting';
}

export function useProgressiveLoader(): LoaderInfo & {
  loadYearly:  () => void;
  loadMonthly: () => void;
  loadDaily:   (variable?: ClimateVariableId) => void;
  reset:       () => void;
  togglePause: () => void;
} {
  // ── Store actions ──────────────────────────────────────────────────────────
  const append           = useStore(s => s.appendChunk);
  const startLoad        = useStore(s => s.startLoading);
  const setGran          = useStore(s => s.setGranularity);
  const storeTogglePause = useStore(s => s.togglePause);
  const isPaused         = useStore(s => s.isPaused);
  const currentRegion    = useStore(s => s.region);

  // ── Local state ────────────────────────────────────────────────────────────
  const [backendStatus, setBackendStatus] = useState<BackendStatus | null>(null);
  const [dataSource, setDataSource]       = useState<LoaderInfo['dataSource']>('detecting');

  // ── Refs ───────────────────────────────────────────────────────────────────
  const scheduler  = useRef(new ProgressiveScheduler());  // synthetic fallback
  const closeSSE   = useRef<(() => void) | null>(null);   // SSE cleanup handle

  // Stable callback — dispatches any chunk to the store
  const onChunk = useCallback((chunk: ProgressiveChunk) => {
    append(chunk);
  }, [append]);

  // ── Helpers ─────────────────────────────────────────────────────────────────

  const cancelAll = useCallback(() => {
    scheduler.current.cancelAll();
    closeSSE.current?.();
    closeSSE.current = null;
  }, []);

  // ── Load yearly overview ──────────────────────────────────────────────────

  const loadYearly = useCallback(() => {
    cancelAll();
    startLoad();
    setGran('yearly');

    if (dataSource === 'backend' && backendStatus?.cachedCount) {
      // Real ERA5 path — open SSE stream
      const url   = buildYearlyURL();
      closeSSE.current = openSSEStream(url, onChunk, () => {}, (err) => {
        console.warn('SSE yearly error:', err, '— falling back to synthetic');
        setDataSource('synthetic');
        _loadSyntheticYearly();
      });
    } else {
      _loadSyntheticYearly();
    }
  }, [dataSource, backendStatus, cancelAll, startLoad, setGran, onChunk]); // eslint-disable-line

  const _loadSyntheticYearly = () => {
    scheduler.current.scheduleYearly(SYNTH_YEARLY, onChunk);
  };

  // ── Load monthly detail ───────────────────────────────────────────────────

  const loadMonthly = useCallback(() => {
    cancelAll();
    startLoad();
    setGran('monthly');

    if (dataSource === 'backend' && backendStatus?.readyRegions.includes(currentRegion)) {
      const url = buildMonthlyURL(currentRegion);
      closeSSE.current = openSSEStream(url, onChunk, () => {}, (err) => {
        console.warn('SSE monthly error:', err, '— falling back to synthetic');
        _loadSyntheticMonthly();
      });
    } else {
      _loadSyntheticMonthly();
    }
  }, [dataSource, backendStatus, currentRegion, cancelAll, startLoad, setGran, onChunk]); // eslint-disable-line

  const _loadSyntheticMonthly = () => {
    const monthly = SYNTH_MONTHLY.filter(r => r.region === currentRegion);
    scheduler.current.scheduleMonthly(monthly, onChunk);
  };

  // ── Load daily resolution ─────────────────────────────────────────────────

  const loadDaily = useCallback((variable: ClimateVariableId = 'temperature') => {
    cancelAll();
    startLoad();
    setGran('daily');

    if (dataSource === 'backend' && backendStatus?.readyRegions.includes(currentRegion)) {
      const url = buildDailyURL(currentRegion, variable);
      closeSSE.current = openSSEStream(url, onChunk, () => {}, (err) => {
        console.warn('SSE daily error:', err, '— falling back to synthetic');
        _loadSyntheticDaily(variable);
      });
    } else {
      _loadSyntheticDaily(variable);
    }
  }, [dataSource, backendStatus, currentRegion, cancelAll, startLoad, setGran, onChunk]); // eslint-disable-line

  const _loadSyntheticDaily = (variable: ClimateVariableId) => {
    const daily = generateDailyRecords(
      SYNTH_MONTHLY.filter(r => r.region === currentRegion),
      currentRegion,
      variable,
    );
    scheduler.current.scheduleDaily(daily, onChunk);
  };

  // ── Reset to overview ─────────────────────────────────────────────────────

  const reset = useCallback(() => {
    cancelAll();
    loadYearly();
  }, [cancelAll, loadYearly]);

  // ── Pause / Resume ────────────────────────────────────────────────────────

  const togglePause = useCallback(() => {
    if (isPaused) {
      scheduler.current.resume();
    } else {
      scheduler.current.pause();
    }
    storeTogglePause();
  }, [isPaused, storeTogglePause]);

  // ── On mount: health check → initial load ─────────────────────────────────

  useEffect(() => {
    let mounted = true;

    const checkHealth = async () => {
      const status = await checkBackendHealth();
      if (!mounted) return;

      setBackendStatus(status);

      if (status.available && status.cachedCount > 0) {
        setDataSource(prev => {
          // First time real data becomes available → switch and reload
          if (prev !== 'backend') {
            console.info('ERA5 data ready — switching from synthetic to real data.');
          }
          return 'backend';
        });
      } else {
        setDataSource(prev => prev === 'backend' ? prev : 'synthetic');
      }
    };

    // Initial check
    checkHealth();

    // Poll every 15 seconds — detects when ERA5 download finishes
    const interval = setInterval(checkHealth, 15_000);

    return () => { mounted = false; clearInterval(interval); cancelAll(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Trigger initial yearly load once data source is determined
  useEffect(() => {
    if (dataSource !== 'detecting') {
      loadYearly();
    }
  }, [dataSource]); // eslint-disable-line react-hooks/exhaustive-deps

  return { backendStatus, dataSource, loadYearly, loadMonthly, loadDaily, reset, togglePause };
}
