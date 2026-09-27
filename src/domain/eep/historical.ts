/** Historical comparability ported from the n8n Historical Comparability Engine. */

import type { EepConfig } from "./config.ts";
import type { Metrics } from "./metrics.ts";
import type { Pattern } from "./patterns.ts";

export interface SnapshotRecord {
  week_number?: number | null;
  week?: number | null;
  exploration_area?: string | null;
  area?: string | null;
  lob?: string | null;
  department?: string | null;
  snapshot_json?: string | SnapshotBody | null;
}

export interface SnapshotBody {
  experience_score?: number | null;
  question_scores?: unknown[];
  area_scores?: unknown[];
}

export interface Comparison {
  area: string;
  area_key: string;
  current_week: number;
  baseline_week: number;
  current_score: number;
  baseline_score: number;
  delta: number;
  direction: "flat" | "improvement" | "deterioration";
}

export interface HistoricalResult {
  comparable: boolean;
  comparison: Comparison | null;
  current_week: number;
  current_area: string;
  previous_same_area_week: number | null;
  note: string | null;
}

function s(v: unknown): string {
  return v === undefined || v === null ? "" : String(v).trim();
}
function norm(v: unknown): string {
  return s(v).toLowerCase().replace(/\s+/g, " ").trim();
}
function parseSnapshot(v: unknown): SnapshotBody {
  if (v && typeof v === "object") return v as SnapshotBody;
  try {
    return JSON.parse(String(v || "{}")) as SnapshotBody;
  } catch {
    return {};
  }
}
export function canonicalArea(v: unknown): string {
  let x = s(v);
  x = x.replace(/^\s*(week|wk)\s*\d+\s*[-_:|]\s*/i, "");
  return norm(x);
}

export function compareHistory(input: {
  scope: { week?: number; area?: string; lob?: string; department?: string };
  metrics: Metrics;
  patterns: Pattern[];
  snapshots: SnapshotRecord[];
  config: EepConfig;
}): { historical: HistoricalResult; patterns: Pattern[] } {
  const scope = input.scope;
  const m = input.metrics;
  const currentWeek = Number(scope.week || 0);
  const currentAreaRaw = scope.area || (m.area_scores.length ? m.area_scores[0]?.area : "") || "";
  const currentArea = canonicalArea(currentAreaRaw);

  const prior = input.snapshots
    .map((r) => ({
      week: Number(r.week_number || r.week || 0),
      area: s(r.exploration_area || r.area),
      area_key: canonicalArea(r.exploration_area || r.area),
      lob: s(r.lob),
      department: s(r.department),
      data: parseSnapshot(r.snapshot_json),
    }))
    .filter((r) => {
      if (!r.week || r.week >= currentWeek) return false;
      if (scope.lob && norm(r.lob) !== norm(scope.lob)) return false;
      if (scope.department && r.department && norm(r.department) !== norm(scope.department))
        return false;
      return true;
    });

  const sameArea = prior
    .filter((r) => currentArea && r.area_key && r.area_key === currentArea)
    .sort((a, b) => b.week - a.week);

  let comparison: Comparison | null = null;
  let comparable = false;
  if (sameArea.length > 0 && m.experience_score !== null && m.experience_score !== undefined) {
    const base = sameArea[0]!;
    const baseScore =
      base.data && typeof base.data.experience_score === "number"
        ? base.data.experience_score
        : null;
    if (baseScore !== null) {
      comparable = true;
      const currentScore = Number(m.experience_score);
      const delta = currentScore - baseScore;
      let direction: Comparison["direction"] = "flat";
      if (delta > 0) direction = "improvement";
      else if (delta < 0) direction = "deterioration";
      comparison = {
        area: currentAreaRaw,
        area_key: currentArea,
        current_week: currentWeek,
        baseline_week: base.week,
        current_score: currentScore,
        baseline_score: baseScore,
        delta,
        direction,
      };
    }
  }

  const patterns = input.patterns.slice();
  const deteriorationThreshold = Number(input.config.thresholds?.deterioration_pts) || 8;
  if (comparable && comparison && Math.abs(comparison.delta) >= deteriorationThreshold) {
    patterns.push({
      type: comparison.direction,
      evidence: comparison as unknown as Record<string, unknown>,
    });
  }

  return {
    patterns,
    historical: {
      comparable,
      comparison,
      current_week: currentWeek,
      current_area: currentAreaRaw,
      previous_same_area_week: comparable && comparison ? comparison.baseline_week : null,
      note: comparable ? null : "No comparable baseline available yet.",
    },
  };
}
