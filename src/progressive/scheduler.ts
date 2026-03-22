// =============================================================================
// PROGRESSIVE SCHEDULER
// The core engine that simulates progressive / streaming data delivery.
//
// How it works:
//   1. Pre-computed data is split into N "chunks" per granularity level.
//   2. Chunks are released at configurable intervals (CHUNK_INTERVAL_MS).
//   3. Each chunk dispatch updates the Zustand store, causing React to
//      re-render only the views that depend on the new data.
//   4. When all chunks for one level are delivered, the scheduler emits
//      an "isLast" flag so the UI can show "refinement complete" feedback.
//
// Thesis mapping: this module implements the "progressive data retrieval /
// progressive loading simulation" requirement described in the thesis proposal.
// In a production system this would be replaced by streaming HTTP responses
// (e.g., HTTP chunked transfer or Server-Sent Events from a backend).
// =============================================================================

import type {
  Granularity, ProgressiveChunk,
  YearlyRecord, MonthlyRecord, DailyRecord,
} from '../types';
import { CHUNK_INTERVAL_MS, CHUNK_COUNT } from '../constants/config';

export type ChunkCallback = (chunk: ProgressiveChunk) => void;

interface PendingItem {
  chunk:    ProgressiveChunk;
  fireAt:   number;           // absolute epoch ms when chunk should fire
  callback: ChunkCallback;
}

export class ProgressiveScheduler {
  private timers:       ReturnType<typeof setTimeout>[] = [];
  private pendingItems: PendingItem[] = [];
  private chunkIdCounter = 0;
  private _isPaused = false;
  private pausedAt  = 0;

  get isPaused(): boolean { return this._isPaused; }

  /**
   * Schedule delivery of yearly records as the first (coarsest) level.
   * Called automatically on app start.
   */
  scheduleYearly(records: YearlyRecord[], onChunk: ChunkCallback): void {
    this.cancelAll();
    this.scheduleChunks('yearly', records, CHUNK_COUNT.yearly, onChunk);
  }

  /**
   * Schedule delivery of monthly records for a region × variable.
   * Triggered when the user selects a region or requests more detail.
   */
  scheduleMonthly(records: MonthlyRecord[], onChunk: ChunkCallback): void {
    this.cancelAll();
    this.scheduleChunks('monthly', records, CHUNK_COUNT.monthly, onChunk);
  }

  /**
   * Schedule delivery of daily records for a region × variable.
   * Triggered when the user drills into a specific time range.
   */
  scheduleDaily(records: DailyRecord[], onChunk: ChunkCallback): void {
    this.cancelAll();
    this.scheduleChunks('daily', records, CHUNK_COUNT.daily, onChunk);
  }

  /** Cancel all pending deliveries (e.g., when user changes selection mid-load) */
  cancelAll(): void {
    this.timers.forEach(clearTimeout);
    this.timers    = [];
    this.pendingItems = [];
    this._isPaused = false;
  }

  /**
   * Pause chunk delivery without losing pending state.
   * All un-fired chunks remain in pendingItems with adjusted fireAt times.
   */
  pause(): void {
    if (this._isPaused || this.pendingItems.length === 0) return;
    this._isPaused = true;
    this.pausedAt  = Date.now();
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }

  /**
   * Resume delivery from where it was paused.
   * Shifts all pending fireAt times by the pause duration so relative
   * spacing between chunks is preserved.
   */
  resume(): void {
    if (!this._isPaused) return;
    const pauseDuration = Date.now() - this.pausedAt;
    this._isPaused = false;

    // Shift each fireAt by the time we were paused
    this.pendingItems = this.pendingItems.map(item => ({
      ...item,
      fireAt: item.fireAt + pauseDuration,
    }));

    // Re-schedule all pending items
    this.timers = this.pendingItems.map(item => {
      const delay = Math.max(0, item.fireAt - Date.now());
      return setTimeout(() => {
        item.chunk.deliveredAt = performance.now();
        item.callback(item.chunk);
        this.pendingItems = this.pendingItems.filter(p => p.chunk.id !== item.chunk.id);
      }, delay);
    });
  }

  // ─── Private helpers ───────────────────────────────────────────────────────

  private scheduleChunks<T extends YearlyRecord | MonthlyRecord | DailyRecord>(
    granularity: Granularity,
    records: T[],
    numChunks: number,
    onChunk: ChunkCallback,
  ): void {
    if (records.length === 0) return;
    this._isPaused = false;

    const now       = Date.now();
    const chunkSize = Math.ceil(records.length / numChunks);
    const interval  = CHUNK_INTERVAL_MS[granularity];

    for (let i = 0; i < numChunks; i++) {
      const slice = records.slice(i * chunkSize, (i + 1) * chunkSize);
      if (slice.length === 0) continue;

      const isLast       = i === numChunks - 1;
      const completeness = (i + 1) / numChunks;
      const delay        = interval * (i + 1);
      const fireAt       = now + delay;

      const chunk: ProgressiveChunk = {
        id:          `chunk-${this.chunkIdCounter++}`,
        granularity,
        region:      (slice[0] as YearlyRecord | MonthlyRecord | DailyRecord).region ?? 'europe',
        variable:    (slice[0] as YearlyRecord | MonthlyRecord | DailyRecord).variable ?? 'temperature',
        records:     slice as ProgressiveChunk['records'],
        deliveredAt: 0,
        completeness,
        isLast,
      };

      const item: PendingItem = { chunk, fireAt, callback: onChunk };
      this.pendingItems.push(item);

      const timer = setTimeout(() => {
        chunk.deliveredAt = performance.now();
        onChunk(chunk);
        this.pendingItems = this.pendingItems.filter(p => p.chunk.id !== chunk.id);
      }, delay);

      this.timers.push(timer);
    }
  }
}
