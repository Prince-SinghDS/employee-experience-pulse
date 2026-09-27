/** Dashboard and no-data payloads ported from the n8n Dashboard Data Builder and No Data Builder. */

import type { EepConfig, Scope } from "./config.ts";
import type { ActionRecord } from "./actions.ts";
import { normalizeStatusKey, text } from "./actions.ts";
import type { HistoricalResult } from "./historical.ts";
import type { Metrics } from "./metrics.ts";
import type { Pattern } from "./patterns.ts";
import type { PrivacyState } from "./privacy.ts";
import type { Rule } from "./rules.ts";

export interface AiBundle {
  qualitative: Record<string, unknown>;
  longitudinal: Record<string, unknown>;
  actions: Record<string, unknown>;
  executive: Record<string, unknown>;
}

function norm(v: unknown): string {
  return text(v).toLowerCase().replace(/\s+/g, " ");
}

const ACTIVE: Record<string, boolean> = {
  recommended: true,
  accepted: true,
  "to do": true,
  "in progress": true,
  blocked: true,
  overdue: true,
};

export interface DashboardAction {
  action_id: string;
  title: string;
  description: string;
  exploration_area: string;
  source_signal: string;
  evidence: string;
  priority: string;
  status: string;
  due_date: string | null;
  source_week: number | null;
  created_at: string | null;
  updated_at: string | null;
  is_new: boolean;
  manager_notes?: string;
  manager_id?: string;
  department?: string;
  lob?: string;
}

function mapAction(a: ActionRecord, isNew: boolean): DashboardAction {
  return {
    action_id: text(a.action_id),
    title: text(a.title),
    description: text(a.description),
    exploration_area: text(a.exploration_area),
    source_signal: text(a.source_signal),
    evidence: text(a.evidence),
    priority: text(a.priority).toLowerCase() || "medium",
    status: normalizeStatusKey(a.status),
    due_date: a.due_date || null,
    source_week: a.source_week != null ? Number(a.source_week) : null,
    created_at: a.created_at || null,
    updated_at: a.updated_at || null,
    is_new: !!isNew,
    manager_notes: text(a.manager_notes),
    manager_id: text(a.manager_id),
    department: text(a.department),
    lob: text(a.lob),
  };
}

function dedupeActions(actions: DashboardAction[]): DashboardAction[] {
  const seen: Record<string, boolean> = {};
  const output: DashboardAction[] = [];
  for (const a of actions) {
    const id = text(a.action_id);
    const key = id || [norm(a.title), norm(a.exploration_area), norm(a.source_signal)].join("|");
    if (seen[key]) continue;
    seen[key] = true;
    output.push(a);
  }
  return output;
}

export interface DashboardPayload {
  ok: boolean;
  state: "ok" | "no_data" | "insufficient";
  scope: Scope;
  programme: {
    current_week: number | null;
    current_area: string | null;
    total_weeks: number;
    has_current_week_data: boolean;
  };
  message?: string;
  privacy:
    | PrivacyState
    | { threshold: number; sample_size: number; meets_threshold: boolean; suppressed: boolean };
  confidence: number | null;
  status: string;
  metrics: Metrics;
  rules: Rule[];
  patterns: Pattern[];
  historical: HistoricalResult;
  ai: AiBundle | null;
  ai_status: {
    invalid: boolean;
    availability: {
      qualitative: boolean;
      longitudinal: boolean;
      actions: boolean;
      executive: boolean;
    };
    pending_credentials?: boolean;
  };
  actions: {
    active: DashboardAction[];
    completed: DashboardAction[];
    new_count: number;
    active_count: number;
    completed_count: number;
  };
  ui_state: {
    show_no_data: boolean;
    show_insufficient_data: boolean;
    show_results: boolean;
    show_ai_warning: boolean;
    show_historical_baseline: boolean;
  };
  available_weeks?: number[];
}

export function emptyMetrics(): Metrics {
  return {
    response_count: 0,
    valid_response_count: 0,
    invalid_response_count: 0,
    eligible_count: null,
    response_rate: null,
    positive_count: 0,
    neutral_count: 0,
    negative_count: 0,
    positive_pct: 0,
    neutral_pct: 0,
    negative_pct: 0,
    experience_score: null,
    scoring_available: false,
    question_scores: [],
    area_scores: [],
    open_response_count: 0,
    completeness: 0,
    data_quality: {
      malformed: 0,
      invalid_ratio: 0,
      raw_response_rows: 0,
      normalized_response_rows: 0,
    },
  };
}

export function buildNoDataPayload(input: {
  scope: Scope;
  config: EepConfig;
  selection_error?: string;
  config_error?: boolean;
  available_weeks?: number[];
}): DashboardPayload {
  let message = "No pulse data available for this selection.";
  if (input.config_error) {
    message = "Spreadsheet is not configured yet. Add the spreadsheet ID to EMPLOYEE_PULSE_CONFIG.";
  } else if (input.selection_error === "no_survey_for_week") {
    message = `No survey was scheduled for week ${input.scope.week}. This is not a zero score, a missed response, or missing sentiment.`;
  }
  return {
    ok: true,
    state: "no_data",
    scope: input.scope,
    programme: {
      current_week: input.scope.week ?? null,
      current_area: input.scope.area || null,
      total_weeks: input.config.weeks_total ?? 16,
      has_current_week_data: false,
    },
    message,
    available_weeks: input.available_weeks ?? [],
    privacy: {
      threshold: input.config.min_response_threshold || 4,
      sample_size: 0,
      meets_threshold: false,
      suppressed: false,
    },
    confidence: null,
    status: "Unknown",
    metrics: emptyMetrics(),
    rules: [],
    patterns: [],
    historical: {
      comparable: false,
      comparison: null,
      current_week: input.scope.week,
      current_area: input.scope.area || "",
      previous_same_area_week: null,
      note: "No comparable baseline available because this pulse has no data.",
    },
    ai: null,
    ai_status: {
      invalid: false,
      availability: { qualitative: false, longitudinal: false, actions: false, executive: false },
    },
    actions: { active: [], completed: [], new_count: 0, active_count: 0, completed_count: 0 },
    ui_state: {
      show_no_data: true,
      show_insufficient_data: false,
      show_results: false,
      show_ai_warning: false,
      show_historical_baseline: false,
    },
  };
}

export function buildDashboardPayload(input: {
  scope: Scope;
  config: EepConfig;
  has_week_data: boolean;
  privacy: PrivacyState;
  metrics: Metrics;
  rules: Rule[];
  patterns: Pattern[];
  historical: HistoricalResult;
  confidence: number | null;
  status: string;
  ai: AiBundle | null;
  aiPendingCredentials?: boolean | undefined;
  existing_actions: ActionRecord[];
  new_actions: ActionRecord[];
}): {
  payload: DashboardPayload;
  persistableNewActions: ActionRecord[];
  result_id: string;
  snapshot_json: string;
} {
  const scope = input.scope;
  const m = input.metrics;
  const currentArea =
    text(scope.area) ||
    (Array.isArray(m.area_scores) && m.area_scores.length ? text(m.area_scores[0]?.area) : "");
  let state: DashboardPayload["state"] = "ok";
  if (!input.has_week_data) state = "no_data";
  else if (input.privacy.suppressed) state = "insufficient";

  const managerId = text(scope.manager_id);
  const department = norm(scope.department);
  const lob = norm(scope.lob);
  const relevant = input.existing_actions.filter((a) => {
    if (!a) return false;
    if (managerId && text(a.manager_id) && text(a.manager_id) !== managerId) return false;
    if (department && text(a.department) && norm(a.department) !== department) return false;
    if (lob && text(a.lob) && norm(a.lob) !== lob) return false;
    return true;
  });
  const dashboardExisting = relevant.map((a) => mapAction(a, false));
  const activeExisting = dashboardExisting.filter((a) => ACTIVE[a.status]);
  const completedExisting = dashboardExisting.filter((a) => a.status === "completed");
  const dashboardNew = state === "ok" ? input.new_actions.map((a) => mapAction(a, true)) : [];
  const combinedActive = dedupeActions(dashboardNew.concat(activeExisting));
  const combinedCompleted = dedupeActions(completedExisting);

  const ai = input.ai;
  const invalid = (part: Record<string, unknown> | undefined) => !!(part && part["_invalid"]);
  const aiInvalid = !!(
    ai &&
    (invalid(ai.executive) ||
      invalid(ai.qualitative) ||
      invalid(ai.longitudinal) ||
      invalid(ai.actions))
  );
  const availability = {
    qualitative: !(ai && invalid(ai.qualitative)),
    longitudinal: !(ai && invalid(ai.longitudinal)),
    actions: !(ai && invalid(ai.actions)),
    executive: !(ai && invalid(ai.executive)),
  };

  const result_id = [
    text(scope.department),
    text(scope.lob),
    String(scope.week),
    currentArea || "all",
  ]
    .join("|")
    .toLowerCase();
  const snapshot_json = JSON.stringify({
    experience_score: m.experience_score,
    question_scores: m.question_scores || [],
    area_scores: m.area_scores || [],
  });

  const payload: DashboardPayload = {
    ok: true,
    state,
    scope,
    programme: {
      current_week: scope.week != null ? Number(scope.week) : null,
      current_area: currentArea,
      total_weeks: input.config.weeks_total != null ? Number(input.config.weeks_total) : 16,
      has_current_week_data: input.has_week_data,
    },
    privacy: input.privacy,
    confidence: input.confidence,
    status: text(input.status) || "Unknown",
    metrics: m,
    rules: input.rules,
    patterns: input.patterns,
    historical: input.historical,
    ai,
    ai_status: {
      invalid: ai == null ? true : aiInvalid,
      availability:
        ai == null
          ? { qualitative: false, longitudinal: false, actions: false, executive: false }
          : availability,
      pending_credentials: !!input.aiPendingCredentials,
    },
    actions: {
      active: combinedActive,
      completed: combinedCompleted,
      new_count: dashboardNew.length,
      active_count: combinedActive.length,
      completed_count: combinedCompleted.length,
    },
    ui_state: {
      show_no_data: state === "no_data",
      show_insufficient_data: state === "insufficient",
      show_results: state === "ok",
      show_ai_warning: ai == null || aiInvalid,
      show_historical_baseline: !!input.historical.comparable,
    },
  };

  return {
    payload,
    persistableNewActions: state === "ok" ? input.new_actions : [],
    result_id,
    snapshot_json,
  };
}

export function resultIdFor(scope: Scope, area: string): string {
  return [text(scope.department), text(scope.lob), String(scope.week), area || "all"]
    .join("|")
    .toLowerCase();
}
