/** AI output parsing and validation. Invalid model output never becomes business data. */

import { asText } from "./text.ts";

export interface AiBundle {
  qualitative: Record<string, unknown>;
  longitudinal: Record<string, unknown>;
  actions: Record<string, unknown>;
  executive: Record<string, unknown>;
}

const HISTORY_CLAIM =
  /\b(improv\w*|declin\w*|deteriorat\w*|persist\w*|recurr\w*|trend\w*|stable|worsen\w*)\b/i;

export function parseAiJson(value: unknown): Record<string, unknown> | null {
  if (value == null) return null;
  if (typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  let s = String(value).trim();
  if (!s) return null;
  s = s
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    const parsed = JSON.parse(s) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      return parsed as Record<string, unknown>;
    return null;
  } catch {
    /* extract object */
  }
  const first = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (first !== -1 && last > first) {
    try {
      const parsed = JSON.parse(s.slice(first, last + 1)) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        return parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

function invalid(
  type: "qualitative" | "longitudinal" | "actions" | "executive",
): Record<string, unknown> {
  if (type === "qualitative") {
    return {
      themes: [],
      positive_signals: [],
      negative_signals: [],
      friction_points: [],
      recurring_concerns: [],
      _invalid: true,
    };
  }
  if (type === "longitudinal") {
    return {
      baseline_available: false,
      recurring_issues: [],
      recurring_themes: [],
      persistent_signals: [],
      valid_patterns: [],
      _invalid: true,
    };
  }
  if (type === "actions") return { actions: [], _invalid: true };
  return {
    what_we_heard: "",
    what_it_means: "",
    what_is_working: [],
    needs_attention: [],
    what_you_should_do: [],
    top_signals: [],
    _invalid: true,
  };
}

function isStringArrayOrObjectArray(value: unknown): boolean {
  return Array.isArray(value);
}

export function validateQualitative(value: unknown): Record<string, unknown> {
  const parsed = parseAiJson(value);
  if (!parsed) return invalid("qualitative");
  for (const key of [
    "themes",
    "positive_signals",
    "negative_signals",
    "friction_points",
    "recurring_concerns",
  ]) {
    if (!isStringArrayOrObjectArray(parsed[key])) return invalid("qualitative");
  }
  return { ...parsed, _invalid: false };
}

export function validateLongitudinal(value: unknown, comparable: boolean): Record<string, unknown> {
  const parsed = parseAiJson(value);
  if (!parsed) return invalid("longitudinal");
  if (typeof parsed["baseline_available"] !== "boolean") return invalid("longitudinal");
  for (const key of [
    "recurring_issues",
    "recurring_themes",
    "persistent_signals",
    "valid_patterns",
  ]) {
    if (!Array.isArray(parsed[key])) return invalid("longitudinal");
  }
  if (!comparable) {
    return {
      baseline_available: false,
      recurring_issues: [],
      recurring_themes: [],
      persistent_signals: [],
      valid_patterns: [],
      _invalid: false,
      _suppressed_without_baseline: true,
    };
  }
  return { ...parsed, _invalid: false };
}

export function validateActions(value: unknown): Record<string, unknown> {
  const parsed = parseAiJson(value);
  if (!parsed || !Array.isArray(parsed["actions"])) return invalid("actions");
  const actions = parsed["actions"].filter((a) => a && typeof a === "object");
  return { actions, _invalid: false };
}

export function validateExecutive(value: unknown, comparable: boolean): Record<string, unknown> {
  const parsed = parseAiJson(value);
  if (!parsed) return invalid("executive");
  if (typeof parsed["what_we_heard"] !== "string" || typeof parsed["what_it_means"] !== "string")
    return invalid("executive");
  for (const key of ["what_is_working", "needs_attention", "what_you_should_do", "top_signals"]) {
    if (!Array.isArray(parsed[key])) return invalid("executive");
  }
  if (!comparable) {
    const scrub = (v: unknown): unknown => {
      if (typeof v === "string") {
        return v
          .split(/(?<=[.!?])\s+/)
          .filter((sentence) => !HISTORY_CLAIM.test(sentence))
          .join(" ")
          .trim();
      }
      if (Array.isArray(v))
        return v
          .map(scrub)
          .filter((item) => asText(item) === "" || !HISTORY_CLAIM.test(asText(item)));
      if (v && typeof v === "object") {
        const copy: Record<string, unknown> = {};
        for (const [k, val] of Object.entries(v as Record<string, unknown>)) copy[k] = scrub(val);
        return copy;
      }
      return v;
    };
    return { ...(scrub(parsed) as Record<string, unknown>), _invalid: false };
  }
  return { ...parsed, _invalid: false };
}

export function unavailableAi(
  pendingCredentials: boolean,
): AiBundle & { pending_credentials: boolean } {
  return {
    qualitative: invalid("qualitative"),
    longitudinal: invalid("longitudinal"),
    actions: invalid("actions"),
    executive: invalid("executive"),
    pending_credentials: pendingCredentials,
  };
}
