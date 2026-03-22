// =============================================================================
// API CLIENT
// Connects the frontend to the FastAPI backend via Server-Sent Events (SSE).
//
// The client checks the backend health endpoint first.
// If the backend is unreachable (no server running, no data downloaded),
// it falls back to the synthetic data generators transparently.
//
// The SSELoader wraps the browser's EventSource API and converts each
// incoming SSE event into the same ProgressiveChunk type that the mock
// scheduler produced — so Zustand and all visualisations work unchanged.
//
// Thesis mapping: replaces the mock ProgressiveScheduler with a real
// HTTP-based progressive data retrieval layer.
// =============================================================================

import type { ProgressiveChunk, Granularity, RegionId, ClimateVariableId } from '../types';

export const API_BASE = 'http://localhost:8000';

// ── Health check ──────────────────────────────────────────────────────────────

export interface BackendStatus {
  available:     boolean;
  readyRegions:  RegionId[];
  cachedCount:   number;
  message:       string;
}

/**
 * Check if the backend is reachable and has data cached.
 * Times out after 2 seconds to not block the initial render.
 */
export async function checkBackendHealth(): Promise<BackendStatus> {
  try {
    const controller = new AbortController();
    const timeout    = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`${API_BASE}/health`, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = await res.json();
    return {
      available:    true,
      readyRegions: json.ready_regions ?? [],
      cachedCount:  json.cache_count   ?? 0,
      message:      json.message       ?? '',
    };
  } catch {
    return {
      available:    false,
      readyRegions: [],
      cachedCount:  0,
      message:      'Backend offline — using synthetic data.',
    };
  }
}

// ── SSE Loader ────────────────────────────────────────────────────────────────

export type ChunkCallback = (chunk: ProgressiveChunk) => void;
export type DoneCallback  = () => void;
export type ErrorCallback = (msg: string) => void;

let chunkCounter = 0;

/**
 * Opens an SSE connection to one of the /stream/* endpoints.
 * Converts each incoming SSE event into a ProgressiveChunk and calls onChunk.
 * Returns a cleanup function that closes the EventSource.
 */
export function openSSEStream(
  url:     string,
  onChunk: ChunkCallback,
  onDone:  DoneCallback,
  onError: ErrorCallback,
): () => void {
  const es = new EventSource(url);
  let deliberatelyClosed = false;

  es.onmessage = (ev: MessageEvent) => {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(ev.data as string);
    } catch {
      return;
    }

    // Terminal events
    if ((data.type as string) === 'done')  { deliberatelyClosed = true; onDone(); es.close(); return; }
    if ((data.type as string) === 'error') { deliberatelyClosed = true; onError(data.message as string); es.close(); return; }
    if ((data.type as string) === 'meta')  return;   // informational only

    // Data chunk — convert to ProgressiveChunk
    const chunk: ProgressiveChunk = {
      id:           `sse-${chunkCounter++}`,
      granularity:  data.granularity  as Granularity,
      region:       (data.region   ?? 'europe')      as RegionId,
      variable:     (data.variable ?? 'temperature') as ClimateVariableId,
      records:      data.records as ProgressiveChunk['records'],
      deliveredAt:  performance.now(),
      completeness: data.completeness as number,
      isLast:       data.is_last as boolean,
    };

    onChunk(chunk);
  };

  es.onerror = () => {
    if (deliberatelyClosed) return;  // normal close after 'done' — not an error
    onError('SSE connection error');
    es.close();
  };

  return () => { deliberatelyClosed = true; es.close(); };
}

// ── Convenience stream builders ───────────────────────────────────────────────

export function buildYearlyURL(
  regions?:   RegionId[],
  variables?: ClimateVariableId[],
  yearStart?: number,
  yearEnd?:   number,
): string {
  const p = new URLSearchParams();
  regions?.forEach(r   => p.append('regions',   r));
  variables?.forEach(v => p.append('variables', v));
  if (yearStart) p.set('year_start', String(yearStart));
  if (yearEnd)   p.set('year_end',   String(yearEnd));
  return `${API_BASE}/stream/yearly?${p}`;
}

export function buildMonthlyURL(
  region:     RegionId,
  variables?: ClimateVariableId[],
  yearStart?: number,
  yearEnd?:   number,
): string {
  const p = new URLSearchParams({ region });
  variables?.forEach(v => p.append('variables', v));
  if (yearStart) p.set('year_start', String(yearStart));
  if (yearEnd)   p.set('year_end',   String(yearEnd));
  return `${API_BASE}/stream/monthly?${p}`;
}

export function buildDailyURL(
  region:    RegionId,
  variable:  ClimateVariableId,
  year?:     number,
  month?:    number,
): string {
  const p = new URLSearchParams({ region, variable });
  if (year)  p.set('year',  String(year));
  if (month) p.set('month', String(month));
  return `${API_BASE}/stream/daily?${p}`;
}
