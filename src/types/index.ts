// =============================================================================
// TYPES — Central type definitions for the Progressive Climate Explorer
// These types define the data model, progressive loading state, and chart config.
// Every module imports from here to maintain a single source of truth.
// =============================================================================

// ─── Climate Domain ──────────────────────────────────────────────────────────

/** The five ERA5-inspired variables we track */
export type ClimateVariableId =
  | 'temperature'
  | 'precipitation'
  | 'humidity'
  | 'wind_speed'
  | 'pressure';

/** Six macro-regions that stand in for full spatial selection */
export type RegionId =
  | 'europe'
  | 'north_america'
  | 'south_america'
  | 'asia'
  | 'africa'
  | 'australia';

/**
 * A single daily observation record.
 * This is the finest-grained data level in the hierarchy.
 */
export interface DailyRecord {
  date: string;        // ISO date: "2010-03-15"
  year: number;
  month: number;       // 1–12
  day: number;         // 1–31
  region: RegionId;
  variable: ClimateVariableId;
  value: number;
  anomaly: number;     // deviation from long-term monthly mean
}

/**
 * Monthly aggregated record — pre-computed from daily records.
 * Includes basic statistics useful for comparison.
 */
export interface MonthlyRecord {
  year: number;
  month: number;       // 1–12
  region: RegionId;
  variable: ClimateVariableId;
  mean: number;
  min: number;
  max: number;
  stddev: number;
  anomaly: number;     // departure from climatological monthly mean
}

/**
 * Yearly aggregated record — the coarsest level shown on first load.
 * Also contains trend information for comparative analysis.
 */
export interface YearlyRecord {
  year: number;
  region: RegionId;
  variable: ClimateVariableId;
  mean: number;
  min: number;
  max: number;
  stddev: number;
  trend: number;       // linear trend estimate (units/decade)
  anomaly: number;     // departure from 1990–2020 baseline
}

// ─── Temporal Granularity ────────────────────────────────────────────────────

/**
 * The three temporal resolutions supported by the progressive system.
 * The system always starts at 'yearly' and refines toward 'daily'.
 */
export type Granularity = 'yearly' | 'monthly' | 'daily';

/** Human-readable labels for each granularity level */
export const GRANULARITY_LABELS: Record<Granularity, string> = {
  yearly:  'Yearly Overview',
  monthly: 'Monthly Detail',
  daily:   'Daily Resolution',
};

// ─── Progressive Loading ──────────────────────────────────────────────────────

/** Describes one "chunk" of data delivered progressively */
export interface ProgressiveChunk {
  id: string;
  granularity: Granularity;
  region: RegionId;
  variable: ClimateVariableId;
  records: YearlyRecord[] | MonthlyRecord[] | DailyRecord[];
  deliveredAt: number;     // performance.now() timestamp
  completeness: number;    // 0–1, how much of this level is now loaded
  isLast: boolean;         // true when all chunks for this level are delivered
}

/** Overall loading state exposed to the UI */
export interface LoadingStatus {
  granularity: Granularity;
  isLoading: boolean;
  completeness: number;    // 0–1
  chunksDelivered: number;
  totalChunks: number;
  startedAt: number | null;
}

// ─── Correlation Matrix ───────────────────────────────────────────────────────

/** A single cell in the variable-pair correlation matrix */
export interface CorrelationCell {
  varA: ClimateVariableId;
  varB: ClimateVariableId;
  r: number;               // Pearson correlation coefficient −1 to +1
}

// ─── Chart / UI ───────────────────────────────────────────────────────────────

export interface Margin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Dimensions {
  width: number;
  height: number;
}

/** Brush selection expressed as a [start, end] year pair */
export type YearRange = [number, number];
