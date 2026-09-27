/** AI output parsing and validation. Invalid model output never becomes business data. */

import { normKey, similarText } from "./actions.ts";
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

function allowedNumbers(source: unknown): Set<string> {
  const set = new Set<string>();
  const blob = JSON.stringify(source ?? {});
  for (const match of blob.matchAll(/\d+(?:\.\d+)?/g)) set.add(match[0]);
  return set;
}

function unsupportedNumber(text: string, allowed: Set<string>): boolean {
  const nums = text.match(/\d+(?:\.\d+)?/g) ?? [];
  return nums.some((n) => !allowed.has(n) && !allowed.has(String(Number(n))));
}

const FINDING_STOP = new Set([
  "with",
  "from",
  "that",
  "this",
  "their",
  "they",
  "them",
  "have",
  "been",
  "were",
  "into",
  "over",
  "about",
  "when",
  "some",
  "more",
  "than",
  "very",
  "team",
  "work",
  "workload",
  "employees",
  "employee",
  "members",
  "because",
  "would",
  "could",
  "should",
  "current",
  "significant",
  "effectively",
  "maintain",
  "overall",
  "through",
  "within",
  "during",
  "without",
  "report",
  "reports",
  "allows",
  "allowing",
]);

/** Same employee-experience finding, including a rephrase that shares its distinctive words. */
export function sameFinding(left: string, right: string): boolean {
  const aText = left.trim();
  const bText = right.trim();
  if (!aText || !bText) return false;
  if (similarText(aText, bText)) return true;
  const stem = (token: string) => token.replace(/(ingly|ing|ed|es|s)$/, "");
  const tokens = (value: string) =>
    new Set(
      normKey(value)
        .split("-")
        .filter((token) => token.length > 4 && !FINDING_STOP.has(token))
        .map(stem)
        .filter((token) => token.length > 4),
    );
  const a = tokens(aText);
  const b = tokens(bText);
  if (a.size < 2 || b.size < 2) return false;
  let shared = 0;
  const longShared: string[] = [];
  for (const token of a) {
    if (!b.has(token)) continue;
    shared += 1;
    if (token.length >= 6) longShared.push(token);
  }
  if (shared >= 3) return true;
  if (shared >= 2 && shared / Math.min(a.size, b.size) >= 0.45) return true;
  if (longShared.some((token) => token.length >= 9)) return true;
  if (longShared.length >= 1 && Math.min(a.size, b.size) <= 8) return true;
  return longShared.some((token) => token.length >= 8) && shared >= 2;
}

function distinctItems<T>(items: T[], textOf: (item: T) => string, limit: number): T[] {
  const kept: T[] = [];
  for (const item of items) {
    const text = textOf(item).trim();
    if (!text) continue;
    if (kept.some((existing) => sameFinding(textOf(existing), text))) continue;
    kept.push(item);
    if (kept.length >= limit) break;
  }
  return kept;
}

export function isManagerSynthesis(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  return typeof (value as Record<string, unknown>)["executive_read"] === "string";
}

/** One structured manager readout. Drops repeated items and numbers that were not supplied. */
export function validateSynthesis(
  value: unknown,
  input: { comparable: boolean; evidence: unknown },
): Record<string, unknown> {
  const parsed = parseAiJson(value);
  if (!parsed || typeof parsed["executive_read"] !== "string") {
    return { ...invalid("executive"), executive_read: "", synthesis_version: 4 };
  }
  const allowed = allowedNumbers(input.evidence);
  const clean = (text: string) => {
    const sentences = text
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean)
      .filter((sentence) => input.comparable || !HISTORY_CLAIM.test(sentence))
      .filter((sentence) => !unsupportedNumber(sentence, allowed));
    return sentences.join(" ").trim();
  };
  const themes = distinctItems(
    (Array.isArray(parsed["themes"]) ? parsed["themes"] : []).filter(
      (item) => item && typeof item === "object",
    ) as Record<string, unknown>[],
    (item) => `${asText(item["title"])} ${asText(item["explanation"])}`,
    5,
  )
    .map((item) => ({
      title: clean(asText(item["title"])),
      explanation: clean(asText(item["explanation"])),
      evidence: clean(asText(item["evidence"])),
      sentiment: asText(item["sentiment"]).toLowerCase() || "neutral",
    }))
    .filter((item) => item.title && item.explanation && item.evidence);
  const needs = distinctItems(
    (Array.isArray(parsed["needs_attention"]) ? parsed["needs_attention"] : []).filter(
      (item) => item && typeof item === "object",
    ) as Record<string, unknown>[],
    (item) => asText(item["signal"]),
    5,
  )
    .map((item) => ({
      signal: clean(asText(item["signal"])),
      why_it_matters: clean(asText(item["why_it_matters"])),
      manager_consideration: clean(asText(item["manager_consideration"])),
    }))
    .filter((item) => item.signal && item.why_it_matters && item.manager_consideration);
  const concern = clean(asText(parsed["main_concern"]));
  const positive = clean(asText(parsed["positive_signal"]));
  const read = clean(asText(parsed["executive_read"]));
  const occupied = [concern, positive].filter(Boolean);
  const working = distinctItems(
    (Array.isArray(parsed["whats_working"]) ? parsed["whats_working"] : []).map((item) =>
      clean(asText(item)),
    ),
    (item) => item,
    4,
  ).filter((item) => item && !occupied.some((taken) => sameFinding(item, taken)));
  let keptConcernNeed = false;
  const distinctNeeds = needs.filter((item) => {
    const text = `${item.signal} ${item.why_it_matters} ${item.manager_consideration}`;
    if (positive && sameFinding(text, positive)) return false;
    if (working.some((taken) => sameFinding(text, taken))) return false;
    if (concern && sameFinding(text, concern)) {
      if (keptConcernNeed) return false;
      keptConcernNeed = true;
      return true;
    }
    return true;
  });
  const distinctThemes = themes.filter((item) => {
    const text = `${item.title} ${item.explanation} ${item.evidence}`;
    return !occupied
      .concat(
        working,
        distinctNeeds.map((need) => `${need.signal} ${need.why_it_matters}`),
      )
      .some((taken) => sameFinding(text, taken));
  });
  const covered = occupied.concat(
    working,
    distinctThemes.map((item) => `${item.title} ${item.explanation} ${item.evidence}`),
    distinctNeeds.map(
      (item) => `${item.signal} ${item.why_it_matters} ${item.manager_consideration}`,
    ),
  );
  const knownQuestions = new Set<string>();
  const evidenceBlob = JSON.stringify(input.evidence);
  for (const match of evidenceBlob.matchAll(/"question_id":"([^"]+)"/g)) {
    if (match[1]) knownQuestions.add(match[1]);
  }
  const interpretations = (
    Array.isArray(parsed["question_interpretations"]) ? parsed["question_interpretations"] : []
  )
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const rec = item as Record<string, unknown>;
      return {
        question_id: asText(rec["question_id"]),
        interpretation: clean(asText(rec["interpretation"])),
      };
    })
    .filter(
      (item) =>
        item.question_id &&
        item.interpretation &&
        knownQuestions.has(item.question_id) &&
        !covered.some((taken) => sameFinding(item.interpretation, taken)),
    );
  return {
    executive_read: read,
    main_concern: concern,
    positive_signal: positive,
    themes: distinctThemes,
    needs_attention: distinctNeeds,
    whats_working: working,
    question_interpretations: interpretations,
    synthesis_version: 4,
    _invalid: false,
  };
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
