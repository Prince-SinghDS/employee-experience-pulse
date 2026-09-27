/** Rule engine ported from the n8n Rule Engine node. */

import type { EepConfig } from "./config.ts";
import type { Metrics } from "./metrics.ts";
import type { PrivacyState } from "./privacy.ts";

export interface Rule {
  id: string;
  severity: string;
  message: string;
  evidence: Record<string, unknown>;
}

function clamp(x: number): number {
  return Math.max(0, Math.min(100, Number(x) || 0));
}
function num(x: unknown, fallback: number): number {
  const n = Number(x);
  return Number.isFinite(n) ? n : fallback;
}

export function evaluateRules(input: {
  config: EepConfig;
  metrics: Metrics;
  privacy: PrivacyState;
  has_week_data: boolean;
  week: number;
  area: string;
}): {
  confidence: number;
  status: string;
  rules: Rule[];
} {
  const m = input.metrics;
  const t = input.config.thresholds;
  const bands = input.config.status_bands;
  const responseCount = num(m.response_count, 0);
  const threshold = Math.max(
    1,
    num(input.privacy.threshold, input.config.min_response_threshold || 4),
  );
  const responseRate = m.response_rate == null ? null : clamp(m.response_rate);
  const completeness = clamp(m.completeness);
  const privacyPassed = !!input.privacy.meets_threshold;
  const countScore = clamp((responseCount / (threshold * 3)) * 100);
  const rateScore = responseRate == null ? 50 : responseRate;
  const completenessScore = completeness;
  const sampleScore = privacyPassed ? 100 : clamp((responseCount * 100) / threshold);
  const invalidRatio = num(m.data_quality?.invalid_ratio, 0);
  const qualityScore = clamp(100 - invalidRatio);
  const confidence = Math.round(
    0.25 * countScore +
      0.2 * rateScore +
      0.2 * completenessScore +
      0.2 * sampleScore +
      0.15 * qualityScore,
  );

  const rules: Rule[] = [];
  const fire = (
    id: string,
    severity: string,
    message: string,
    evidence: Record<string, unknown>,
  ) => {
    rules.push({ id, severity, message, evidence });
  };

  if (
    m.scoring_available &&
    m.experience_score != null &&
    m.experience_score < num(t.low_score, 55)
  ) {
    fire("low_score", "high", "Experience score is below the defined threshold.", {
      score: m.experience_score,
      threshold: num(t.low_score, 55),
    });
  }
  if (m.negative_pct != null && m.negative_pct > num(t.high_negative_pct, 35)) {
    fire("high_negative", "high", "A high concentration of negative responses was detected.", {
      negative_pct: m.negative_pct,
      threshold: num(t.high_negative_pct, 35),
    });
  }
  if (m.neutral_pct != null && m.neutral_pct > num(t.high_neutral_pct, 40)) {
    fire(
      "high_neutral",
      "medium",
      "A high concentration of neutral responses may indicate uncertainty or disengagement.",
      {
        neutral_pct: m.neutral_pct,
        threshold: num(t.high_neutral_pct, 40),
      },
    );
  }
  if (responseRate != null && responseRate < num(t.low_response_rate, 40)) {
    fire("low_response_rate", "medium", "Response rate is below the defined threshold.", {
      response_rate: responseRate,
      threshold: num(t.low_response_rate, 40),
    });
  }
  const lowQuestions = Array.isArray(m.question_scores)
    ? m.question_scores.filter((q) => q.score != null && q.score < num(t.low_score, 55))
    : [];
  if (lowQuestions.length >= 2) {
    fire("multi_question_signal", "high", "Multiple questions indicate a weak experience signal.", {
      questions: lowQuestions.map((q) => q.question_id),
      count: lowQuestions.length,
    });
  }
  if (invalidRatio > 10) {
    fire(
      "data_quality_warning",
      "medium",
      "A meaningful portion of closed responses could not be scored.",
      {
        invalid_ratio: invalidRatio,
      },
    );
  }

  const score = m.experience_score;
  const lowScore = m.scoring_available && score != null && score < num(t.low_score, 55);
  const veryLowScore = m.scoring_available && score != null && score < num(bands.attention, 45);
  const highNegative = m.negative_pct != null && m.negative_pct > num(t.high_negative_pct, 35);
  const veryHighNegative =
    m.negative_pct != null && m.negative_pct > num(t.high_negative_pct, 35) + 15;

  let status = "Healthy";
  if (!input.has_week_data || !m.scoring_available) status = "Unknown";
  else if (veryLowScore || (veryHighNegative && responseCount >= threshold)) status = "Critical";
  else if (lowScore || highNegative || lowQuestions.length >= 2) status = "Needs Attention";
  else if (
    (score != null && score < num(bands.healthy, 75)) ||
    (m.neutral_pct != null && m.neutral_pct > num(t.high_neutral_pct, 40)) ||
    (responseRate != null && responseRate < num(t.low_response_rate, 40))
  ) {
    status = "Watch";
  } else status = "Healthy";

  return { confidence, status, rules };
}
