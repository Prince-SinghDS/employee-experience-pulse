import { readFileSync } from "node:fs";
import { applyMutation, runActionEngine, type ActionRecord, type HistoryRow } from "./actions.ts";
import { buildSurveyActions } from "./evidence-actions.ts";
import { isManagerSynthesis, validateSynthesis, type AiBundle } from "./ai.ts";
import { unavailableAi } from "./ai.ts";
import { DEFAULT_CONFIG, type EepConfig, type Scope } from "./config.ts";
import type { EepDb } from "./db.ts";
import type { DashboardPayload } from "./dashboard.ts";
import { resultIdFor } from "./dashboard.ts";
import { payloadFromDeterministic, runDeterministic, type DeterministicPulse } from "./pipeline.ts";
import { latestSurveyWeek, surveyTabsFromSheets, type SheetInput } from "./weeks.ts";

export interface AiRunner {
  (pulse: DeterministicPulse): Promise<{ bundle: AiBundle; pendingCredentials: boolean }>;
}

export interface EepService {
  sheets: SheetInput[];
  config: EepConfig;
  db: EepDb;
  runAi: AiRunner;
}

export function loadSeed(dir: string): {
  sheets: SheetInput[];
  actions: ActionRecord[];
  configRows: { config_key: string; config_json: string }[];
} {
  const surveys = JSON.parse(readFileSync(`${dir}/surveys.json`, "utf8")) as {
    sheets: SheetInput[];
  };
  const actions = JSON.parse(readFileSync(`${dir}/actions.json`, "utf8")) as ActionRecord[];
  const configRows = JSON.parse(readFileSync(`${dir}/config.json`, "utf8")) as {
    config_key: string;
    config_json: string;
  }[];
  return { sheets: surveys.sheets, actions, configRows };
}

export const ACTION_CATALOG_VERSION = "2";

export function surveyActionsFor(
  sheets: SheetInput[],
  configRows: { config_key: string; config_json: string }[],
  now?: Date | undefined,
): ActionRecord[] {
  const options = buildOptions(configRows, sheets);
  return buildSurveyActions({
    sheets,
    department: options.departments[0] ?? "",
    managerId: options.managers[0] ?? "",
    lob: "",
    now,
  });
}

/** Replace the imported action list once. Later manager edits are kept. */
export function ensureActionCatalog(
  db: EepDb,
  sheets: SheetInput[],
  configRows: { config_key: string; config_json: string }[],
  now?: Date | undefined,
): void {
  if (db.getMeta("action_catalog_version") === ACTION_CATALOG_VERSION) return;
  const actions = surveyActionsFor(sheets, configRows, now);
  db.deleteAllActions();
  for (const action of actions) db.upsertAction(action);
  db.setMeta("action_catalog_version", ACTION_CATALOG_VERSION);
}

export function buildOptions(
  configRows: { config_key: string; config_json: string }[],
  sheets: SheetInput[],
) {
  const opt = configRows.find((r) => String(r.config_key).toLowerCase() === "options");
  let departments: string[] = [];
  let lobs: string[] = [];
  let managers: string[] = [];
  let weeksTotal = 16;
  if (opt) {
    const cj = JSON.parse(opt.config_json || "{}") as Record<string, unknown>;
    if (Array.isArray(cj["departments"])) departments = cj["departments"].map(String);
    if (Array.isArray(cj["lobs"])) lobs = cj["lobs"].map(String);
    if (Array.isArray(cj["managers"])) managers = cj["managers"].map(String);
    if (Number(cj["weeks_total"]) > 0) weeksTotal = Number(cj["weeks_total"]);
  }
  const tabs = surveyTabsFromSheets(sheets);
  const explorationAreas = [...new Set(tabs.map((t) => t.area))];
  return {
    departments,
    lobs,
    managers,
    explorationAreas,
    weeksTotal,
    surveyWeeks: tabs.map((t) => ({ week: t.week, area: t.area })).sort((a, b) => a.week - b.week),
    latestSurveyWeek: latestSurveyWeek(sheets),
  };
}

function scopeWithArea(scope: Scope, area: string): Scope {
  return { ...scope, area };
}

export async function loadDashboard(
  service: EepService,
  requested: Scope,
): Promise<DashboardPayload> {
  const snapshots = service.db.listSnapshots();
  const pulse = runDeterministic({
    scope: requested,
    sheets: service.sheets,
    snapshots,
    config: service.config ?? DEFAULT_CONFIG,
  });
  const scope = scopeWithArea(requested, pulse.area || requested.area);
  pulse.scope = scope;

  if (!pulse.has_week_data || !pulse.metrics || !pulse.historical) {
    return payloadFromDeterministic({ pulse, ai: null, existing: [], newActions: [] }).payload;
  }

  const resultId = resultIdFor(scope, pulse.area);
  const cached = service.db.getResult(resultId);
  let ai: AiBundle | null = null;
  let pending = true;
  let ranAi = false;
  if (cached && !cached.ai_pending && cached.payload_json) {
    const parsed = JSON.parse(cached.payload_json) as DashboardPayload;
    const executive = parsed.ai?.executive;
    if (isManagerSynthesis(executive) && executive?.["synthesis_version"] === 4) {
      ai = parsed.ai;
      pending = false;
    } else if (isManagerSynthesis(executive) && pulse.metrics && pulse.historical) {
      ai = {
        ...parsed.ai!,
        executive: validateSynthesis(executive, {
          comparable: pulse.historical.comparable === true,
          evidence: {
            metrics: pulse.metrics,
            historical: pulse.historical,
            comments: pulse.safe_comments,
          },
        }),
      };
      pending = false;
    }
  }
  if (!ai) {
    const ran = await service.runAi(pulse);
    ai = ran.bundle;
    pending = ran.pendingCredentials;
    ranAi = !ran.pendingCredentials;
  }

  let newActions: ActionRecord[] = [];
  if (ranAi && ai && !ai.actions?.["_invalid"] && pulse.privacy && !pulse.privacy.suppressed) {
    const drafts = Array.isArray(ai.actions?.["actions"]) ? (ai.actions["actions"] as never[]) : [];
    const engine = runActionEngine({
      scope,
      metrics: pulse.metrics,
      config: pulse.config,
      aiActions: drafts,
      existing: service.db.listActions(),
    });
    newActions = engine.new_actions;
  }

  const built = payloadFromDeterministic({
    pulse,
    ai,
    aiPendingCredentials: pending,
    existing: service.db.listActions(),
    newActions,
  });

  if (built.payload.state !== "no_data" && built.result_id) {
    for (const action of built.persistableNewActions) service.db.upsertAction(action);
    const refreshed = payloadFromDeterministic({
      pulse,
      ai,
      aiPendingCredentials: pending,
      existing: service.db.listActions(),
      newActions: [],
    });
    service.db.saveResult({
      result_id: built.result_id,
      state: refreshed.payload.state,
      payload_json: JSON.stringify(refreshed.payload),
      snapshot_json: refreshed.snapshot_json,
      ai_pending: pending,
    });
    return refreshed.payload;
  }
  return built.payload;
}

export function programmeFor(service: EepService, scope: Omit<Scope, "week" | "area">) {
  const weeks = [];
  let latest: number | null = null;
  for (let week = 1; week <= (service.config.weeks_total || 16); week++) {
    const pulse = runDeterministic({
      scope: { ...scope, week, area: "" },
      sheets: service.sheets,
      snapshots: service.db.listSnapshots(),
      config: service.config,
    });
    const survey =
      pulse.selection_error !== "no_survey_for_week" &&
      pulse.selection_error !== "invalid_week" &&
      !!pulse.area;
    if (survey && pulse.has_week_data) latest = week;
    weeks.push({
      week,
      survey,
      explorationArea: pulse.area || null,
      hasData: pulse.has_week_data,
      state: !survey
        ? ("no_survey" as const)
        : !pulse.has_week_data
          ? ("no_data" as const)
          : pulse.privacy?.suppressed
            ? ("insufficient" as const)
            : ("ok" as const),
      experienceScore: pulse.metrics?.experience_score ?? null,
      responseCount: pulse.has_week_data ? (pulse.metrics?.response_count ?? null) : null,
    });
  }
  return { totalWeeks: service.config.weeks_total || 16, latestSurveyWeek: latest, weeks };
}

export function listManagerActions(
  service: EepService,
  managerId: string,
  department: string,
): ActionRecord[] {
  return service.db.listActions().filter((a) => {
    if (textManager(a.manager_id) !== managerId) return false;
    if (department && a.department && a.department !== department) return false;
    return true;
  });
}

function textManager(v: string): string {
  return String(v ?? "").trim();
}

export function saveActionBundle(
  service: EepService,
  input: {
    managerId: string;
    actionId: string;
    status?: string | undefined;
    priority?: string | undefined;
    due?: string | undefined;
    notes?: string | undefined;
    today?: string | undefined;
  },
): { ok: true; applied: boolean; action: ActionRecord } | { ok: false; errors: string[] } {
  const existing = service.db.getAction(input.actionId);
  if (!existing) return { ok: false, errors: ["invalid_action_id"] };
  const ops: { op: string; value?: unknown; note?: unknown }[] = [];
  const status = input.status?.trim();
  if (status && status.toLowerCase() !== String(existing.status).trim().toLowerCase()) {
    if (status.toLowerCase() === "completed") ops.push({ op: "complete" });
    else if (status.toLowerCase() === "dismissed") ops.push({ op: "dismiss" });
    else ops.push({ op: "status", value: status });
  }
  if (
    input.priority &&
    input.priority.toLowerCase() !== String(existing.priority).trim().toLowerCase()
  ) {
    ops.push({ op: "priority", value: input.priority });
  }
  if (input.due && input.due !== String(existing.due_date).slice(0, 10)) {
    ops.push({ op: "due_date", value: input.due });
  }
  if (input.notes !== undefined && input.notes !== String(existing.manager_notes ?? "")) {
    ops.push({ op: "note", note: input.notes });
  }
  let cursor = existing;
  const history: HistoryRow[] = [];
  let applied = false;
  for (const op of ops) {
    const result = applyMutation({
      existing: cursor,
      op: op.op,
      value: op.value,
      note: op.note,
      manager_id: input.managerId,
      today: input.today,
    });
    if (!result.ok) return { ok: false, errors: result.errors };
    if (result.apply) applied = true;
    cursor = result.resulting;
    history.push(...result.history);
  }
  if (applied) {
    service.db.upsertAction(cursor);
    service.db.insertHistory(history);
  }
  return { ok: true, applied, action: cursor };
}

export function mutateAction(
  service: EepService,
  input: {
    managerId: string;
    actionId: string;
    op: string;
    value?: unknown;
    note?: unknown;
    today?: string;
  },
): { ok: true; applied: boolean; action: ActionRecord } | { ok: false; errors: string[] } {
  const existing = service.db.getAction(input.actionId);
  const result = applyMutation({
    existing,
    op: input.op,
    value: input.value,
    note: input.note,
    manager_id: input.managerId,
    today: input.today,
  });
  if (!result.ok) return { ok: false, errors: result.errors };
  if (result.apply) {
    service.db.upsertAction(result.resulting);
    service.db.insertHistory(result.history as HistoryRow[]);
  }
  return { ok: true, applied: result.apply, action: result.resulting };
}
