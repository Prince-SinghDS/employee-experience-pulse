/** Privacy / anonymity gate ported from the n8n Privacy / Anonymity Gate node. */

import type { EepConfig } from "./config.ts";
import type { NormalizedRow } from "./normalize.ts";

export interface SafeComment {
  area: string;
  question_id: string;
  question_text: string;
  text: string;
}

export interface PrivacyState {
  threshold: number;
  sample_size: number;
  meets_threshold: boolean;
  qualitative_allowed: boolean;
  suppressed: boolean;
  identifier_fields_removed: boolean;
  employee_level_data_exposed: boolean;
}

export function applyPrivacy(input: {
  config: EepConfig;
  week_rows: NormalizedRow[];
  respondent_count: number;
}): { privacy: PrivacyState; safe_rows: NormalizedRow[]; safe_comments: SafeComment[] } {
  const threshold = Number(input.config.min_response_threshold || 4);
  const respondents = Number(input.respondent_count || 0);
  const meetsThreshold = respondents >= threshold;
  const safe_rows = input.week_rows.map((r) => ({
    week: r.week,
    department: r.department,
    lob: r.lob,
    exploration_area: r.exploration_area,
    question_id: r.question_id,
    question_text: r.question_text,
    response_type: r.response_type,
    response_raw: r.response_raw,
    comment: r.comment || "",
  }));
  const safe_comments = meetsThreshold
    ? safe_rows
        .filter((r) => r.response_type === "opentext" && String(r.comment || "").trim() !== "")
        .map((r) => ({
          area: r.exploration_area,
          question_id: r.question_id,
          question_text: r.question_text,
          text: String(r.comment).trim(),
        }))
    : [];
  return {
    privacy: {
      threshold,
      sample_size: respondents,
      meets_threshold: meetsThreshold,
      qualitative_allowed: meetsThreshold,
      suppressed: !meetsThreshold,
      identifier_fields_removed: true,
      employee_level_data_exposed: false,
    },
    safe_rows,
    safe_comments,
  };
}
