/** Deterministic pulse pipeline: normalize → privacy → metrics → rules → patterns → history. */

import { DEFAULT_CONFIG, type EepConfig, type Scope } from "./config.ts";
import { buildDashboardPayload, buildNoDataPayload, type DashboardPayload } from "./dashboard.ts";
import { compareHistory, type SnapshotRecord } from "./historical.ts";
import { computeMetrics } from "./metrics.ts";
import { normalizeAndMerge } from "./normalize.ts";
import { detectPatterns } from "./patterns.ts";
import { applyPrivacy } from "./privacy.ts";
import { evaluateRules } from "./rules.ts";
import { selectWeekTab, type SheetInput } from "./weeks.ts";
import type { ActionRecord } from "./actions.ts";
import type { AiBundle } from "./ai.ts";

export interface DeterministicPulse {
  scope: Scope;
  config: EepConfig;
  selection_error: string;
  has_week_data: boolean;
  area: string;
  privacy: ReturnType<typeof applyPrivacy>["privacy"] | null;
  metrics: ReturnType<typeof computeMetrics> | null;
  rules: ReturnType<typeof evaluateRules>["rules"];
  patterns: ReturnType<typeof detectPatterns>;
  historical: ReturnType<typeof compareHistory>["historical"] | null;
  confidence: number | null;
  status: string;
  safe_comments: ReturnType<typeof applyPrivacy>["safe_comments"];
  available_survey_weeks: number[];
}

export function runDeterministic(input: {
  scope: Scope;
  sheets: SheetInput[];
  snapshots: SnapshotRecord[];
  config?: EepConfig;
  eligibleTab?: string;
}): DeterministicPulse {
  const config = input.config ?? DEFAULT_CONFIG;
  const selection = selectWeekTab(input.sheets, input.scope.week, input.eligibleTab ?? "");
  const scope: Scope = { ...input.scope, area: selection.area };
  if (selection.has_tab !== "yes" || !selection.tab) {
    return {
      scope,
      config,
      selection_error: selection.selection_error,
      has_week_data: false,
      area: "",
      privacy: null,
      metrics: null,
      rules: [],
      patterns: [],
      historical: null,
      confidence: null,
      status: "Unknown",
      safe_comments: [],
      available_survey_weeks: selection.available_survey_weeks,
    };
  }
  const sheet = input.sheets.find((s) => s.title === selection.tab!.title);
  const normalized = normalizeAndMerge({
    scope,
    config,
    area: selection.area,
    rawRows: sheet?.rows ?? [],
  });
  const privacy = applyPrivacy({
    config,
    week_rows: normalized.week_rows,
    respondent_count: normalized.respondent_count,
  });
  const metrics = computeMetrics({
    config,
    safe_rows: privacy.safe_rows,
    respondent_count: normalized.respondent_count,
    eligible_count: normalized.eligible_count,
    malformed_count: normalized.malformed_count,
    all_rows_length: normalized.all_rows.length,
  });
  const ruled = evaluateRules({
    config,
    metrics,
    privacy: privacy.privacy,
    has_week_data: normalized.has_week_data,
    week: normalized.week,
    area: normalized.area,
  });
  const basePatterns = detectPatterns({ metrics, safe_comments: privacy.safe_comments });
  const history = compareHistory({
    scope,
    metrics,
    patterns: basePatterns,
    snapshots: input.snapshots,
    config,
  });
  return {
    scope,
    config,
    selection_error: "",
    has_week_data: normalized.has_week_data,
    area: selection.area,
    privacy: privacy.privacy,
    metrics,
    rules: ruled.rules,
    patterns: history.patterns,
    historical: history.historical,
    confidence: ruled.confidence,
    status: ruled.status,
    safe_comments: privacy.safe_comments,
    available_survey_weeks: selection.available_survey_weeks,
  };
}

export function payloadFromDeterministic(input: {
  pulse: DeterministicPulse;
  ai: AiBundle | null;
  aiPendingCredentials?: boolean;
  existing: ActionRecord[];
  newActions: ActionRecord[];
}): {
  payload: DashboardPayload;
  persistableNewActions: ActionRecord[];
  result_id: string;
  snapshot_json: string | null;
} {
  const pulse = input.pulse;
  if (!pulse.has_week_data || !pulse.metrics || !pulse.privacy || !pulse.historical) {
    const payload = buildNoDataPayload({
      scope: pulse.scope,
      config: pulse.config,
      selection_error: pulse.selection_error,
      available_weeks: pulse.available_survey_weeks,
    });
    return { payload, persistableNewActions: [], result_id: "", snapshot_json: null };
  }
  const built = buildDashboardPayload({
    scope: pulse.scope,
    config: pulse.config,
    has_week_data: pulse.has_week_data,
    privacy: pulse.privacy,
    metrics: pulse.metrics,
    rules: pulse.rules,
    patterns: pulse.patterns,
    historical: pulse.historical,
    confidence: pulse.confidence,
    status: pulse.status,
    ai: input.ai,
    aiPendingCredentials: input.aiPendingCredentials,
    existing_actions: input.existing,
    new_actions: input.newActions,
  });
  return {
    payload: built.payload,
    persistableNewActions: built.persistableNewActions,
    result_id: built.result_id,
    snapshot_json: built.payload.state === "ok" ? built.snapshot_json : null,
  };
}
