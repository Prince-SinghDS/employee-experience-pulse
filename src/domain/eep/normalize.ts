/** Response normalization ported from the n8n Normalize & Merge node. */

import type { EepConfig, Scope } from "./config.ts";

export interface NormalizedRow {
  week: number;
  department: string;
  lob: string;
  exploration_area: string;
  question_id: string;
  question_text: string;
  response_type: string;
  response_raw: string;
  comment: string;
}

export interface EligibleRow {
  department?: string;
  Department?: string;
  lob?: string;
  LOB?: string;
  "Line of Business"?: string;
  week?: string | number;
  week_number?: string | number;
  Week?: string | number;
  "Week Number"?: string | number;
  eligible_count?: string | number;
  eligible?: string | number;
  headcount?: string | number;
  "Eligible Count"?: string | number;
  Headcount?: string | number;
}

const META_COLS = new Set([
  "employee name",
  "name",
  "email",
  "employee email",
  "employee id",
  "employee_id",
  "area of exploration",
  "area",
  "exploration area",
  "exploration",
  "department",
  "lob",
  "line of business",
  "week",
  "week number",
  "timestamp",
  "submitted at",
  "submission timestamp",
  "row_number",
  "id",
]);

const ORDINAL: Record<string, string> = {
  "very difficult": "1",
  "very dissatisfied": "1",
  "strongly disagree": "1",
  never: "1",
  "very unhappy": "1",
  "very poor": "1",
  "not at all": "1",
  "very unsafe": "1",
  "very unclear": "1",
  difficult: "2",
  dissatisfied: "2",
  disagree: "2",
  rarely: "2",
  unhappy: "2",
  poor: "2",
  seldom: "2",
  unsafe: "2",
  unclear: "2",
  "somewhat difficult": "2",
  neutral: "3",
  okay: "3",
  ok: "3",
  moderate: "3",
  average: "3",
  somewhat: "3",
  sometimes: "3",
  unsure: "3",
  mixed: "3",
  manageable: "4",
  satisfied: "4",
  agree: "4",
  often: "4",
  happy: "4",
  good: "4",
  mostly: "4",
  clear: "4",
  safe: "4",
  "very manageable": "5",
  "very satisfied": "5",
  "strongly agree": "5",
  always: "5",
  "very happy": "5",
  excellent: "5",
  completely: "5",
  "very clear": "5",
  "very safe": "5",
};

const ORDINAL_KEYS = Object.keys(ORDINAL).sort((a, b) => b.length - a.length);

function text(v: unknown): string {
  return v === undefined || v === null ? "" : String(v).trim();
}
function norm(v: unknown): string {
  return text(v).toLowerCase();
}
function isMetaColumn(header: string): boolean {
  return META_COLS.has(norm(header));
}

function getIdentifier(row: Record<string, string>): string {
  return text(
    row["Email"] ||
      row["email"] ||
      row["Employee Email"] ||
      row["Employee email"] ||
      row["Employee ID"] ||
      row["employee_id"] ||
      row["Employee Name"] ||
      row["employee"] ||
      row["name"],
  );
}

export function normalizeClosedValue(value: unknown): string {
  const rawValue = text(value);
  if (!rawValue) return "";
  if (/^[1-5](?:\.0)?$/.test(rawValue)) return String(parseInt(rawValue, 10));
  const lower = rawValue.toLowerCase();
  if (lower === "yes") return "yes";
  if (lower === "sometimes") return "sometimes";
  if (lower === "no") return "no";
  const lead = lower.split(/[\u2014\u2013:-]/)[0]?.trim() ?? "";
  for (const key of ORDINAL_KEYS) {
    if (lead === key || lead.indexOf(key) === 0) return ORDINAL[key] ?? "";
  }
  for (const key of ORDINAL_KEYS) {
    if (lower.indexOf(key) !== -1) return ORDINAL[key] ?? "";
  }
  return "";
}

function explicitType(header: string): "" | "open" | "closed" {
  const lc = norm(header);
  if (
    lc.includes("open") ||
    lc.includes("comment") ||
    lc.includes("feedback") ||
    lc.includes("suggestion") ||
    lc.includes("context") ||
    lc.includes("solution")
  ) {
    return "open";
  }
  if (
    lc.includes("closed") ||
    lc.includes("rating") ||
    lc.includes("score") ||
    lc.includes("scale") ||
    lc.includes("metric")
  ) {
    return "closed";
  }
  return "";
}

export interface NormalizeResult {
  scope: Scope;
  config: EepConfig;
  week: number;
  area: string;
  all_rows: NormalizedRow[];
  week_rows: NormalizedRow[];
  eligible_count: number | null;
  respondent_count: number;
  malformed_count: number;
  unknown_question_count: number;
  has_week_data: boolean;
  has_respondents: boolean;
}

export function normalizeAndMerge(input: {
  scope: Scope;
  config: EepConfig;
  area: string;
  rawRows: Record<string, string>[];
  eligibleRows?: EligibleRow[];
}): NormalizeResult {
  const scope = input.scope;
  const selectedWeek = Number(scope.week || 0);
  const selectedArea = String(input.area || "").trim();
  const rows: NormalizedRow[] = [];
  const scopedIdentifiers = new Set<string>();
  let malformedCount = 0;
  let unknownQuestionCount = 0;

  for (const r of input.rawRows) {
    const identifier = getIdentifier(r);
    const rowDepartment = text(r["department"] || r["Department"] || scope.department);
    const rowLob = text(r["lob"] || r["LOB"] || r["Line of Business"] || scope.lob);
    const departmentMatches = !scope.department || norm(rowDepartment) === norm(scope.department);
    const lobMatches = !scope.lob || norm(rowLob) === norm(scope.lob);
    if (!departmentMatches || !lobMatches) continue;
    const rowWeek = selectedWeek;
    const rowArea = selectedArea;
    if (!rowWeek || !rowArea) {
      malformedCount++;
      continue;
    }
    if (identifier) scopedIdentifiers.add(norm(identifier));
    let scorableFound = false;

    for (const h of Object.keys(r)) {
      if (isMetaColumn(h)) continue;
      const value = text(r[h]);
      if (!value) continue;
      const declaredType = explicitType(h);
      let responseType = "";
      let responseRaw = "";
      let comment = "";

      if (declaredType === "open") {
        responseType = "opentext";
        comment = value;
      } else if (declaredType === "closed") {
        const normalized = normalizeClosedValue(value);
        if (normalized !== "") {
          responseType =
            normalized === "yes" || normalized === "sometimes" || normalized === "no"
              ? "yes_sometimes_no"
              : "rating5";
          responseRaw = normalized;
          scorableFound = true;
        } else {
          responseType = "unknown";
          responseRaw = value;
          unknownQuestionCount++;
        }
      } else {
        const normalized = normalizeClosedValue(value);
        if (normalized !== "") {
          responseType =
            normalized === "yes" || normalized === "sometimes" || normalized === "no"
              ? "yes_sometimes_no"
              : "rating5";
          responseRaw = normalized;
          scorableFound = true;
        } else {
          responseType = "opentext";
          comment = value;
        }
      }

      rows.push({
        week: rowWeek,
        department: rowDepartment,
        lob: rowLob,
        exploration_area: rowArea,
        question_id: text(h),
        question_text: text(h),
        response_type: responseType,
        response_raw: responseRaw,
        comment,
      });
    }
    if (!scorableFound) malformedCount++;
  }

  const respondentCount = scopedIdentifiers.size;

  const eligMap: Record<string, number> = {};
  for (const e of input.eligibleRows ?? []) {
    const department = norm(e.department || e.Department);
    const lob = norm(e.lob || e.LOB || e["Line of Business"]);
    const eWeek = text(e.week || e.week_number || e.Week || e["Week Number"]);
    const countValue = text(
      e.eligible_count || e.eligible || e.headcount || e["Eligible Count"] || e.Headcount,
    );
    const count = parseInt(countValue, 10);
    if (Number.isNaN(count)) continue;
    eligMap[`${department}|${lob}|${eWeek}`] = count;
  }
  const requestedKey = `${norm(scope.department)}|${norm(scope.lob)}|${String(selectedWeek)}`;
  let eligible: number | null = eligMap[requestedKey] ?? null;
  if (eligible === null) {
    const fallbackKey = `${norm(scope.department)}||${String(selectedWeek)}`;
    if (eligMap[fallbackKey] !== undefined) eligible = eligMap[fallbackKey] ?? null;
  }

  return {
    scope,
    config: input.config,
    week: selectedWeek,
    area: selectedArea,
    all_rows: rows,
    week_rows: rows,
    eligible_count: eligible,
    respondent_count: respondentCount,
    malformed_count: malformedCount,
    unknown_question_count: unknownQuestionCount,
    has_week_data: rows.length > 0,
    has_respondents: respondentCount > 0,
  };
}
