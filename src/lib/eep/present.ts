import type { DashboardPayload } from "../../domain/eep/dashboard.ts";
import type { ActionRecord } from "../../domain/eep/actions.ts";
import { displayStatus, normalizeStatusKey } from "../../domain/eep/actions.ts";
import { asLines, asText, containsObjectObject } from "../../domain/eep/text.ts";
import type {
  ActionItem,
  ActionStatus,
  Priority,
  PulseSummary,
  PulseView,
  Signal,
  SignalTone,
  StoredActionStatus,
  Theme,
} from "./types.ts";

const PRIORITY: Record<string, Priority> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};
const STATUS: Record<string, StoredActionStatus> = {
  recommended: "To Do",
  accepted: "To Do",
  "to do": "To Do",
  "in progress": "In Progress",
  blocked: "Blocked",
  completed: "Completed",
  dismissed: "Dismissed",
};

function toneFrom(value: unknown): SignalTone {
  const s = asText(value).toLowerCase();
  if (s.includes("positive") || s === "low") return "positive";
  if (s.includes("high") || s.includes("negative") || s.includes("critical")) return "critical";
  if (s.includes("medium") || s.includes("attention") || s.includes("neutral")) return "attention";
  return "neutral";
}

function themesFrom(value: unknown): Theme[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return { title: item, description: "" };
      if (!item || typeof item !== "object") return null;
      const rec = item as Record<string, unknown>;
      const title = asText(rec["theme"] ?? rec["title"] ?? rec["name"]);
      const description = asText(
        rec["evidence_summary"] ?? rec["description"] ?? rec["summary"] ?? rec["explanation"],
      );
      if (!title) return null;
      const theme: Theme = {
        title,
        description,
        tone: toneFrom(rec["sentiment"] ?? rec["severity"]),
      };
      return theme;
    })
    .filter((t): t is Theme => t != null);
}

function signalsFrom(value: unknown, fallbackTone: SignalTone): Signal[] {
  return asLines(value).map((line) => ({ title: line, description: "", tone: fallbackTone }));
}

function titleCasePriority(value: string): Priority {
  return PRIORITY[value.toLowerCase()] ?? "Medium";
}

export function toActionItem(action: ActionRecord, managerId: string, today?: string): ActionItem {
  const rawKey = normalizeStatusKey(action.status);
  const rawStatus = STATUS[rawKey] ?? "To Do";
  const shown = displayStatus(action, today);
  const status: ActionStatus = shown === "Overdue" ? "Overdue" : rawStatus;
  const evidence = asLines(action.evidence);
  const approach = asLines(action.description);
  return {
    id: action.action_id,
    title: asText(action.title),
    priority: titleCasePriority(action.priority || "medium"),
    status,
    rawStatus,
    explorationArea: asText(action.exploration_area),
    sourceWeek: Number(action.source_week ?? 0),
    due: (action.due_date || "").slice(0, 10),
    updated: action.updated_at || action.created_at || "",
    source: asText(action.source_signal),
    whyItMatters: asText(action.description),
    evidence: evidence.length ? evidence : [],
    approach: approach.length ? approach : [],
    notes: asText(action.manager_notes),
    assignedToMe: !managerId || action.manager_id === managerId,
  };
}

export function toPulseView(payload: DashboardPayload): PulseView {
  if (payload.state === "no_data") {
    return {
      state: "no_data",
      message: payload.message || "No pulse data available for this selection.",
      summary: null,
      aiAvailable: false,
    };
  }
  if (payload.state === "insufficient") {
    const threshold = "threshold" in payload.privacy ? payload.privacy.threshold : 4;
    const sample = "sample_size" in payload.privacy ? payload.privacy.sample_size : 0;
    return {
      state: "insufficient",
      message: `Survey responses exist (${sample}), but fewer than ${threshold} are required before qualitative analysis can be shown. Insufficient data is not a zero score.`,
      summary: null,
      aiAvailable: false,
    };
  }

  const m = payload.metrics;
  const ai = payload.ai;
  const executive = (ai?.executive ?? {}) as Record<string, unknown>;
  const qualitative = (ai?.qualitative ?? {}) as Record<string, unknown>;
  const aiAvailable =
    payload.ai_status.availability.executive &&
    payload.ai_status.availability.qualitative &&
    !executive["_invalid"];
  const historical = payload.historical;
  const working = asLines(executive["what_is_working"]).concat(
    asLines(qualitative["positive_signals"]),
  );
  const attentionLines = asLines(executive["needs_attention"]).concat(
    asLines(qualitative["negative_signals"]),
    asLines(qualitative["friction_points"]),
  );
  const ruleLines = payload.rules.map((r) => asText(r.message)).filter(Boolean);
  const patternLines = payload.patterns.map((p) => asText(p.message)).filter(Boolean);

  const summary: PulseSummary = {
    context: {
      department: payload.scope.department,
      lob: payload.scope.lob || "All LOBs",
      manager: payload.scope.manager_id,
      week: payload.scope.week,
      explorationArea: payload.programme.current_area || payload.scope.area || "",
    },
    experienceScore: m.experience_score,
    scoreScale: 100,
    responses: m.response_count,
    responseRate: m.response_rate,
    programmeWeek: payload.programme.current_week ?? payload.scope.week,
    programmeLength: payload.programme.total_weeks,
    status: payload.status,
    confidence: payload.confidence == null ? "—" : `${payload.confidence}%`,
    comparison:
      historical.comparable && historical.comparison
        ? {
            available: true,
            baselineWeek: historical.comparison.baseline_week,
            note: `Week ${historical.comparison.current_week} score ${historical.comparison.current_score} compared with week ${historical.comparison.baseline_week} score ${historical.comparison.baseline_score} (${historical.comparison.direction}, delta ${historical.comparison.delta}).`,
          }
        : { available: false },
    privacyProtected: "suppressed" in payload.privacy ? !!payload.privacy.suppressed : false,
    aiAvailable,
    readout: {
      overall:
        asText(executive["what_we_heard"]) ||
        patternLines[0] ||
        ruleLines[0] ||
        "Deterministic scores are available. Written synthesis is unavailable.",
      concern: asText(attentionLines[0]) || ruleLines[0] || "No attention signal was returned.",
      positive: asText(working[0]) || "No positive narrative was returned.",
      ...(historical.comparable
        ? { changed: historical.note ?? historical.comparison?.direction ?? "" }
        : {}),
    },
    keySignals: (Array.isArray(executive["top_signals"]) ? executive["top_signals"] : [])
      .map((item) => {
        const title = asText(item);
        if (!title) return null;
        const rec = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
        return {
          title,
          description: asText(rec["explanation"] || rec["evidence"]),
          tone: toneFrom(rec["severity"]),
        } satisfies Signal;
      })
      .filter((s): s is Signal => s != null)
      .concat(
        payload.patterns
          .filter((p) => p.message)
          .slice(0, 3)
          .map((p) => ({
            title: asText(p.message),
            description: asText(p.evidence?.["question_text"] ?? ""),
            tone: toneFrom(p.severity),
          })),
      )
      .slice(0, 4),
    whatWeHeard: asText(executive["what_we_heard"]) || asText(executive["what_it_means"]),
    themes: themesFrom(qualitative["themes"]),
    working: [...new Set(working)].slice(0, 6),
    attention: [...new Set(attentionLines)].slice(0, 6).map((text) => ({ text, critical: false })),
    sentiment: { positive: m.positive_pct, neutral: m.neutral_pct, negative: m.negative_pct },
    recommendations: payload.actions.active.slice(0, 4).map((a) => ({
      id: a.action_id,
      title: asText(a.title),
      priority: titleCasePriority(a.priority),
      sourceWeek: a.source_week ?? payload.scope.week,
      explorationArea: asText(a.exploration_area),
      evidence: asText(a.evidence),
    })),
    questions: m.question_scores.map((q) => ({
      question: asText(q.question_text || q.question_id),
      type:
        q.response_type === "opentext" || q.score == null
          ? ("open_text" as const)
          : ("scale" as const),
      responses: q.count,
      score: q.scorable ? q.score : null,
      scaleMax: 100,
    })),
    patterns: payload.patterns
      .filter((p) => asText(p.message))
      .map((p) => ({ label: asText(p.type).replace(/_/g, " "), detail: asText(p.message) })),
    interpretation: asText(executive["what_it_means"]) || ruleLines.join(" "),
  };

  if (containsObjectObject(summary)) {
    return {
      state: "error",
      message: "A display value was not text.",
      summary: null,
      aiAvailable: false,
    };
  }
  return { state: "ok", message: "", summary, aiAvailable };
}

export function assertNoObjectObject(value: unknown): void {
  if (containsObjectObject(value)) throw new Error("Rendered value contains [object Object]");
}
