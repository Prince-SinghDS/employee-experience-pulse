/**
 * Action priority, deduplication, due dates, and mutations.
 * Ported from Action Priority & Dedup Engine, Validate Mutation, and Mutation Handler.
 */

import type { EepConfig, Scope } from "./config.ts";
import { canonicalArea } from "./historical.ts";
import type { Metrics } from "./metrics.ts";

export interface ActionRecord {
  action_id: string;
  source_week: number | null;
  exploration_area: string;
  source_signal: string;
  evidence: string;
  title: string;
  description: string;
  priority: string;
  original_priority: string;
  due_date: string;
  status: string;
  department: string;
  lob: string;
  manager_id: string;
  action_signature: string;
  manager_notes: string;
  created_at: string;
  updated_at: string;
  completed_at: string;
}

export interface AiActionDraft {
  title?: unknown;
  description?: unknown;
  exploration_area?: unknown;
  source_signal?: unknown;
  evidence?: unknown;
  suggested_priority?: unknown;
}

const OPEN_STATUSES: Record<string, boolean> = {
  recommended: true,
  accepted: true,
  "to do": true,
  "in progress": true,
  blocked: true,
  overdue: true,
};

const PRIORITY_ORDER: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };

export function normKey(v: unknown): string {
  return String(v == null ? "" : v)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function text(v: unknown): string {
  return String(v == null ? "" : v).trim();
}

export function normalizeStatusKey(v: unknown): string {
  const s = text(v).toLowerCase();
  if (s === "recommended") return "recommended";
  if (s === "accepted") return "accepted";
  if (s === "to do" || s === "todo") return "to do";
  if (s === "in progress" || s === "in-progress") return "in progress";
  if (s === "blocked") return "blocked";
  if (s === "overdue") return "overdue";
  if (s === "completed" || s === "complete") return "completed";
  if (s === "dismissed" || s === "dismiss") return "dismissed";
  return s;
}

export function similarText(left: string, right: string): boolean {
  const tokens = (value: string) =>
    new Set(
      normKey(value)
        .split("-")
        .filter((token) => token.length > 3),
    );
  const a = tokens(left);
  const b = tokens(right);
  if (!a.size || !b.size) return false;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared += 1;
  const union = a.size + b.size - shared;
  return union > 0 && shared / union >= 0.45;
}

export function actionSignature(
  scope: { department?: string; lob?: string },
  area: string,
  sourceSignal: string,
): string {
  return [normKey(scope.department), normKey(scope.lob), normKey(area), normKey(sourceSignal)].join(
    "|",
  );
}

function normalizePriority(v: unknown): string {
  const p = text(v).toLowerCase();
  if (PRIORITY_ORDER[p] !== undefined) return p;
  return "medium";
}

function evidencePriorityCap(metrics: Metrics, area: string): string {
  const areaScoreObj = (metrics.area_scores || []).find((x) => normKey(x.area) === normKey(area));
  const areaScore = areaScoreObj ? areaScoreObj.score : null;
  if ((areaScore != null && areaScore < 40) || metrics.negative_pct >= 60) return "critical";
  if ((areaScore != null && areaScore < 55) || metrics.negative_pct >= 40) return "high";
  if ((areaScore != null && areaScore < 70) || metrics.neutral_pct >= 40) return "medium";
  return "low";
}

export function validatedPriority(metrics: Metrics, area: string, aiPriority: unknown): string {
  const suggested = normalizePriority(aiPriority);
  const cap = evidencePriorityCap(metrics, area);
  if ((PRIORITY_ORDER[suggested] ?? 1) > (PRIORITY_ORDER[cap] ?? 1)) return cap;
  return suggested;
}

function getPulseDate(scope: Scope, config: EepConfig, now: Date): Date {
  const candidates = [
    scope.pulse_date,
    scope.pulse_publication_date,
    scope.week_date,
    config.pulse_date,
    config.pulse_publication_date,
  ];
  for (const v of candidates) {
    if (!v) continue;
    const dt = new Date(v);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return now;
}

function getDeadlineDays(config: EepConfig): number {
  for (const v of [
    config.action_deadline_days,
    config.action_default_due_days,
    config.deadline_days,
  ]) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 14;
}

export function calculateDueDate(scope: Scope, config: EepConfig, now = new Date()): string {
  const baseDate = getPulseDate(scope, config, now);
  const days = getDeadlineDays(config);
  const due = new Date(baseDate.getTime() + days * 86400000);
  return due.toISOString().slice(0, 10);
}

export interface ActionEngineResult {
  new_actions: ActionRecord[];
  surfaced_existing: ActionRecord[];
  skipped_actions: { reason: string; index?: number; title?: string; action_signature?: string }[];
}

export function runActionEngine(input: {
  scope: Scope;
  metrics: Metrics;
  config: EepConfig;
  aiActions: AiActionDraft[];
  existing: ActionRecord[];
  now?: Date;
}): ActionEngineResult {
  const now = input.now ?? new Date();
  const scope = input.scope;
  const openActionsBySignature: Record<string, ActionRecord> = {};

  for (const a of input.existing) {
    const status = normalizeStatusKey(a.status);
    if (!OPEN_STATUSES[status]) continue;
    let signature = text(a.action_signature);
    const area = text(a.exploration_area);
    const signal = text(a.source_signal);
    if (!signature && area && signal) signature = actionSignature(scope, area, signal);
    if (signature) openActionsBySignature[signature] = a;
    if (area && signal) openActionsBySignature[actionSignature(scope, area, signal)] = a;
  }

  const new_actions: ActionRecord[] = [];
  const surfaced_existing: ActionRecord[] = [];
  const skipped_actions: ActionEngineResult["skipped_actions"] = [];
  const generatedSignatures: Record<string, boolean> = {};

  input.aiActions.forEach((a, idx) => {
    if (!a || typeof a !== "object") {
      skipped_actions.push({ reason: "invalid_action_object", index: idx });
      return;
    }
    const area = text(a.exploration_area) || text(scope.area) || "General";
    const sourceSignal = text(a.source_signal);
    const title = text(a.title);
    const description = text(a.description);
    if (!sourceSignal || !title || !description) {
      skipped_actions.push({
        reason: "missing_action_evidence_fields",
        index: idx,
        title,
        source_signal: sourceSignal,
      } as ActionEngineResult["skipped_actions"][number]);
      return;
    }
    if (text(scope.area) && canonicalArea(area) !== canonicalArea(scope.area)) {
      skipped_actions.push({
        reason: "unrelated_exploration_area",
        index: idx,
        title,
      });
      return;
    }
    const similarExisting = input.existing.find((existing) => {
      const status = normalizeStatusKey(existing.status);
      if (!OPEN_STATUSES[status]) return false;
      if (canonicalArea(existing.exploration_area) !== canonicalArea(area)) return false;
      if (existing.source_week != null && Number(existing.source_week) !== Number(scope.week)) {
        return false;
      }
      return (
        similarText(existing.title, title) ||
        similarText(existing.source_signal, sourceSignal) ||
        similarText(existing.title, sourceSignal)
      );
    });
    if (similarExisting) {
      surfaced_existing.push(similarExisting);
      return;
    }
    const signature = actionSignature(scope, area, sourceSignal);
    if (generatedSignatures[signature]) {
      skipped_actions.push({ reason: "duplicate_ai_action", action_signature: signature, title });
      return;
    }
    generatedSignatures[signature] = true;
    const existing = openActionsBySignature[signature];
    if (existing) {
      surfaced_existing.push(existing);
      return;
    }
    const priority = validatedPriority(input.metrics, area, a.suggested_priority);
    const actionId = "act_" + signature + "|w" + String(scope.week);
    new_actions.push({
      action_id: actionId,
      source_week: scope.week,
      exploration_area: area,
      source_signal: sourceSignal,
      evidence: text(a.evidence),
      title,
      description,
      priority,
      original_priority: normalizePriority(a.suggested_priority),
      due_date: calculateDueDate(scope, input.config, now),
      status: "To Do",
      department: text(scope.department),
      lob: text(scope.lob),
      manager_id: text(scope.manager_id),
      action_signature: signature,
      manager_notes: "",
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
      completed_at: "",
    });
  });

  return { new_actions, surfaced_existing, skipped_actions };
}

export function dateOnly(v: unknown): string | null {
  if (!v) return null;
  const value = text(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString().slice(0, 10);
}

export function isOverdue(
  action: { status: string; due_date: string },
  today = new Date().toISOString().slice(0, 10),
): boolean {
  const status = normalizeStatusKey(action.status);
  if (status === "completed" || status === "dismissed") return false;
  const due = dateOnly(action.due_date);
  if (!due) return false;
  return due < today;
}

export function displayStatus(
  action: { status: string; due_date: string },
  today?: string,
): string {
  const raw = normalizeStatusKey(action.status);
  if (isOverdue(action, today)) return "Overdue";
  return raw;
}

const VALID_OPS = ["status", "priority", "due_date", "note", "complete", "dismiss"] as const;
export type MutationOp = (typeof VALID_OPS)[number];

const VALID_STATUS = [
  "recommended",
  "accepted",
  "to do",
  "in progress",
  "blocked",
  "completed",
  "dismissed",
];
const VALID_PRIORITY = ["low", "medium", "high", "critical"];

export function validateMutation(input: {
  op: string;
  action_id: string;
  value?: unknown;
  note?: unknown;
  manager_id: string;
  today?: string | undefined;
}): { valid: boolean; errors: string[]; op: string } {
  const errors: string[] = [];
  const op = text(input.op).toLowerCase();
  if (!input.manager_id) errors.push("missing_manager_mapping");
  if (!text(input.action_id)) errors.push("invalid_action_id");
  if (!VALID_OPS.includes(op as MutationOp)) errors.push("invalid_op");
  if (op === "status" && !VALID_STATUS.includes(normalizeStatusKey(input.value)))
    errors.push("invalid_status");
  if (op === "priority" && !VALID_PRIORITY.includes(text(input.value).toLowerCase()))
    errors.push("invalid_priority");
  if (op === "due_date") {
    const raw = text(input.value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) errors.push("invalid_due_date");
    else {
      const today = input.today ?? new Date().toISOString().slice(0, 10);
      if (raw < today) errors.push("due_date_in_past");
    }
  }
  if (op === "note" && !text(input.note)) errors.push("empty_note");
  return { valid: errors.length === 0, errors, op };
}

function titleStatus(v: unknown): string {
  const s = text(v).toLowerCase();
  if (s === "recommended") return "Recommended";
  if (s === "accepted") return "Accepted";
  if (s === "to do" || s === "todo") return "To Do";
  if (s === "in progress" || s === "in-progress") return "In Progress";
  if (s === "blocked") return "Blocked";
  if (s === "completed" || s === "complete") return "Completed";
  if (s === "dismissed" || s === "dismiss") return "Dismissed";
  return "";
}
function titlePriority(v: unknown): string {
  const p = text(v).toLowerCase();
  if (p === "low") return "Low";
  if (p === "medium") return "Medium";
  if (p === "high") return "High";
  if (p === "critical") return "Critical";
  return "";
}

export interface HistoryRow {
  history_id: string;
  action_id: string;
  change_type: string;
  old_value: string;
  new_value: string;
  note: string;
  changed_by: string;
  changed_at: string;
}

export function applyMutation(input: {
  existing: ActionRecord | null;
  op: string;
  value?: unknown;
  note?: unknown;
  manager_id: string;
  now?: Date | undefined;
  today?: string | undefined;
}):
  | { ok: false; errors: string[]; apply: false; action_id?: string }
  | {
      ok: true;
      apply: boolean;
      action_id: string;
      update: Partial<ActionRecord>;
      history: HistoryRow[];
      resulting: ActionRecord;
      message?: string;
    } {
  const validated = validateMutation({
    op: input.op,
    action_id: input.existing?.action_id || "",
    value: input.value,
    note: input.note,
    manager_id: input.manager_id,
    today: input.today,
  });
  if (!input.existing || !input.existing.action_id) {
    return { ok: false, errors: ["invalid_action_id"], apply: false };
  }
  if (!validated.valid)
    return {
      ok: false,
      errors: validated.errors,
      apply: false,
      action_id: input.existing.action_id,
    };
  if (
    !input.existing.manager_id ||
    String(input.existing.manager_id) !== String(input.manager_id)
  ) {
    return {
      ok: false,
      errors: ["unauthorized"],
      apply: false,
      action_id: input.existing.action_id,
    };
  }

  const now = (input.now ?? new Date()).toISOString();
  const existing = input.existing;
  const changes: { change_type: string; old_value: string; new_value: string }[] = [];
  const update: Partial<ActionRecord> = { updated_at: now };
  const currentStatus = titleStatus(existing.status) || text(existing.status);
  const currentPriority = titlePriority(existing.priority) || text(existing.priority);
  const same = (a: unknown, b: unknown) => text(a).toLowerCase() === text(b).toLowerCase();
  const op = validated.op;

  if (op === "status") {
    const newStatus = titleStatus(input.value);
    if (!newStatus)
      return { ok: false, errors: ["invalid_status"], apply: false, action_id: existing.action_id };
    if (!same(currentStatus, newStatus)) {
      changes.push({
        change_type: "status",
        old_value: text(existing.status),
        new_value: newStatus,
      });
      update.status = newStatus;
      if (newStatus === "Completed") update.completed_at = now;
      else if (currentStatus === "Completed" && newStatus !== "Completed") update.completed_at = "";
    }
  } else if (op === "complete") {
    if (!same(currentStatus, "Completed")) {
      changes.push({
        change_type: "status",
        old_value: text(existing.status),
        new_value: "Completed",
      });
      update.status = "Completed";
      update.completed_at = now;
    }
  } else if (op === "dismiss") {
    if (!same(currentStatus, "Dismissed")) {
      changes.push({
        change_type: "status",
        old_value: text(existing.status),
        new_value: "Dismissed",
      });
      update.status = "Dismissed";
      update.completed_at = "";
    }
  } else if (op === "priority") {
    const newPriority = titlePriority(input.value);
    if (!newPriority)
      return {
        ok: false,
        errors: ["invalid_priority"],
        apply: false,
        action_id: existing.action_id,
      };
    if (!same(currentPriority, newPriority)) {
      changes.push({
        change_type: "priority",
        old_value: text(existing.priority),
        new_value: newPriority,
      });
      update.priority = newPriority;
    }
  } else if (op === "due_date") {
    const newDueDate = text(input.value);
    if (text(existing.due_date) !== newDueDate) {
      changes.push({
        change_type: "due_date",
        old_value: text(existing.due_date),
        new_value: newDueDate,
      });
      update.due_date = newDueDate;
    }
  } else if (op === "note") {
    const newNote = text(input.note);
    const oldNote = text(existing.manager_notes);
    if (oldNote !== newNote) {
      changes.push({ change_type: "note", old_value: oldNote, new_value: newNote });
      update.manager_notes = newNote;
    }
  }

  if (changes.length === 0) {
    return {
      ok: true,
      apply: false,
      action_id: existing.action_id,
      message: "No changes required",
      update: {},
      history: [],
      resulting: existing,
    };
  }

  const history: HistoryRow[] = changes.map((c, i) => ({
    history_id: `${existing.action_id}|${Date.now()}|${i}`,
    action_id: existing.action_id,
    change_type: c.change_type,
    old_value: c.old_value,
    new_value: c.new_value,
    note: c.change_type === "note" ? text(input.note) : "",
    changed_by: text(input.manager_id),
    changed_at: now,
  }));
  const resulting = { ...existing, ...update };
  return { ok: true, apply: true, action_id: existing.action_id, update, history, resulting };
}
