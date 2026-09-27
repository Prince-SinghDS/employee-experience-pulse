/** Metrics engine ported from the n8n Metrics Engine node. */

import type { EepConfig } from "./config.ts";
import type { NormalizedRow } from "./normalize.ts";

export interface QuestionScore {
  question_id: string;
  question_text: string;
  response_type: string;
  count: number;
  valid: number;
  invalid: number;
  score: number | null;
  scorable: boolean;
}

export interface AreaScore {
  area: string;
  count: number;
  valid: number;
  score: number | null;
}

export interface Metrics {
  response_count: number;
  valid_response_count: number;
  invalid_response_count: number;
  eligible_count: number | null;
  response_rate: number | null;
  positive_count: number;
  neutral_count: number;
  negative_count: number;
  positive_pct: number;
  neutral_pct: number;
  negative_pct: number;
  experience_score: number | null;
  scoring_available: boolean;
  question_scores: QuestionScore[];
  area_scores: AreaScore[];
  open_response_count: number;
  completeness: number;
  data_quality: {
    malformed: number;
    invalid_ratio: number;
    raw_response_rows: number;
    normalized_response_rows: number;
  };
}

function norm(v: unknown): string {
  return String(v == null ? "" : v)
    .trim()
    .toLowerCase();
}

export function computeMetrics(input: {
  config: EepConfig;
  safe_rows: NormalizedRow[];
  respondent_count: number;
  eligible_count: number | null;
  malformed_count: number;
  all_rows_length: number;
}): Metrics {
  const scoring = input.config.scoring;
  const scoringTypes = scoring.types;
  const scoreDef = (type: string) =>
    scoringTypes[type] ||
    scoringTypes[scoring.default_type] || { valid: [], map: {}, contributes: false };

  let valid = 0;
  let invalid = 0;
  let openCount = 0;
  let positiveCount = 0;
  let neutralCount = 0;
  let negativeCount = 0;
  let scoreSum = 0;
  let scoreN = 0;
  const perQuestion: Record<
    string,
    {
      question_id: string;
      question_text: string;
      response_type: string;
      count: number;
      valid: number;
      invalid: number;
      scoreSum: number;
      scoreN: number;
      scorable: boolean;
    }
  > = {};
  const perArea: Record<
    string,
    { area: string; count: number; valid: number; scoreSum: number; scoreN: number }
  > = {};

  for (const r of input.safe_rows) {
    const responseType = norm(r.response_type);
    const def = scoreDef(responseType);
    const questionId = String(r.question_id || "unknown");
    const questionText = String(r.question_text || questionId);
    const area = String(r.exploration_area || "General");
    if (!perQuestion[questionId]) {
      perQuestion[questionId] = {
        question_id: questionId,
        question_text: questionText,
        response_type: responseType,
        count: 0,
        valid: 0,
        invalid: 0,
        scoreSum: 0,
        scoreN: 0,
        scorable: def.contributes === true,
      };
    }
    const qd = perQuestion[questionId]!;
    qd.count++;
    if (!perArea[area]) perArea[area] = { area, count: 0, valid: 0, scoreSum: 0, scoreN: 0 };
    const ad = perArea[area]!;
    ad.count++;

    if (!def.contributes) {
      if (responseType === "opentext" && String(r.comment || "").trim() !== "") openCount++;
      continue;
    }
    const rawValue = norm(r.response_raw);
    if (rawValue === "") {
      invalid++;
      qd.invalid++;
      continue;
    }
    if (Array.isArray(def.valid) && def.valid.length > 0 && def.valid.indexOf(rawValue) === -1) {
      invalid++;
      qd.invalid++;
      continue;
    }
    const mapped = def.map ? def.map[rawValue] : undefined;
    if (
      mapped === undefined ||
      mapped === null ||
      typeof mapped !== "number" ||
      !Number.isFinite(mapped)
    ) {
      invalid++;
      qd.invalid++;
      continue;
    }
    valid++;
    qd.valid++;
    qd.scoreSum += mapped;
    qd.scoreN++;
    ad.valid++;
    ad.scoreSum += mapped;
    ad.scoreN++;
    scoreSum += mapped;
    scoreN++;
    if (mapped >= 67) positiveCount++;
    else if (mapped >= 34) neutralCount++;
    else negativeCount++;
  }

  const question_scores: QuestionScore[] = Object.keys(perQuestion).map((key) => {
    const qd = perQuestion[key]!;
    return {
      question_id: qd.question_id,
      question_text: qd.question_text,
      response_type: qd.response_type,
      count: qd.count,
      valid: qd.valid,
      invalid: qd.invalid,
      score: qd.scoreN ? Math.round(qd.scoreSum / qd.scoreN) : null,
      scorable: qd.scorable,
    };
  });
  const area_scores: AreaScore[] = Object.keys(perArea).map((key) => {
    const ad = perArea[key]!;
    return {
      area: ad.area,
      count: ad.count,
      valid: ad.valid,
      score: ad.scoreN ? Math.round(ad.scoreSum / ad.scoreN) : null,
    };
  });

  const respondents = Number(input.respondent_count || 0);
  const eligible =
    input.eligible_count !== null &&
    input.eligible_count !== undefined &&
    String(input.eligible_count) !== ""
      ? Number(input.eligible_count)
      : null;
  const response_rate =
    eligible !== null && Number.isFinite(eligible) && eligible > 0
      ? Math.round((respondents * 100) / eligible)
      : null;
  const closedAttempts = valid + invalid;
  const completeness = closedAttempts > 0 ? Math.round((valid * 100) / closedAttempts) : 0;
  const scoring_available = question_scores.some((q) => q.scorable === true && q.valid > 0);
  const experience_score = scoring_available && scoreN > 0 ? Math.round(scoreSum / scoreN) : null;
  const denominator = positiveCount + neutralCount + negativeCount;
  const positive_pct = denominator > 0 ? Math.round((positiveCount * 100) / denominator) : 0;
  const neutral_pct = denominator > 0 ? Math.round((neutralCount * 100) / denominator) : 0;
  const negative_pct = denominator > 0 ? Math.round((negativeCount * 100) / denominator) : 0;
  const malformed = Number(input.malformed_count || 0);
  const invalid_ratio = closedAttempts > 0 ? Math.round((invalid * 100) / closedAttempts) : 0;

  return {
    response_count: respondents,
    valid_response_count: valid,
    invalid_response_count: invalid,
    eligible_count: eligible,
    response_rate,
    positive_count: positiveCount,
    neutral_count: neutralCount,
    negative_count: negativeCount,
    positive_pct,
    neutral_pct,
    negative_pct,
    experience_score,
    scoring_available,
    question_scores,
    area_scores,
    open_response_count: openCount,
    completeness,
    data_quality: {
      malformed,
      invalid_ratio,
      raw_response_rows: input.all_rows_length,
      normalized_response_rows: input.safe_rows.length,
    },
  };
}
