/** Pattern detection ported from the n8n Pattern Detection Engine node. */

import type { Metrics } from "./metrics.ts";
import type { SafeComment } from "./privacy.ts";

export interface Pattern {
  type: string;
  severity?: string;
  message?: string;
  question_id?: string | null;
  score?: number | null;
  areas?: unknown;
  evidence?: Record<string, unknown>;
}

export function detectPatterns(input: {
  metrics: Metrics;
  safe_comments: SafeComment[];
}): Pattern[] {
  const m = input.metrics;
  const questionScores = (m.question_scores || []).filter((q) => q && q.score != null);
  const patterns: Pattern[] = [];
  const add = (
    type: string,
    severity: string,
    message: string,
    evidence: Record<string, unknown>,
  ) => {
    patterns.push({ type, severity, message, evidence });
  };

  const strongestPositive = questionScores
    .slice()
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  if (strongestPositive && (strongestPositive.score ?? 0) >= 75) {
    add(
      "strongest_positive",
      "positive",
      "This is the strongest positive signal in the current pulse.",
      {
        question_id: strongestPositive.question_id,
        question_text: strongestPositive.question_text,
        score: strongestPositive.score,
        response_count: strongestPositive.valid,
      },
    );
  }

  const weakestQuestion = questionScores.slice().sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];
  if (weakestQuestion && (weakestQuestion.score ?? 100) < 60) {
    add(
      "weakest_question",
      (weakestQuestion.score ?? 100) < 45 ? "high" : "medium",
      "This is the weakest scored question in the current pulse.",
      {
        question_id: weakestQuestion.question_id,
        question_text: weakestQuestion.question_text,
        score: weakestQuestion.score,
        response_count: weakestQuestion.valid,
      },
    );
  }

  const weakQuestions = questionScores.filter((q) => (q.score ?? 100) < 60);
  if (weakQuestions.length >= 2) {
    add(
      "multiple_weak_questions",
      "high",
      "Multiple questions indicate a common experience concern.",
      {
        questions: weakQuestions.map((q) => ({
          question_id: q.question_id,
          question_text: q.question_text,
          score: q.score,
        })),
      },
    );
  }

  if (m.negative_pct != null && m.negative_pct >= 50) {
    add(
      "concentrated_negative",
      "high",
      "Negative responses make up at least half of scored responses.",
      {
        negative_pct: m.negative_pct,
        threshold: 50,
      },
    );
  }
  if (m.neutral_pct != null && m.neutral_pct >= 40) {
    add(
      "high_neutral",
      "medium",
      "A large neutral response share may indicate uncertainty or a lack of strong sentiment.",
      {
        neutral_pct: m.neutral_pct,
        threshold: 40,
      },
    );
  }
  const commentCount = input.safe_comments.length;
  if (
    m.experience_score != null &&
    m.experience_score >= 70 &&
    m.negative_pct != null &&
    m.negative_pct >= 25 &&
    commentCount >= 3
  ) {
    add(
      "quant_qual_tension",
      "medium",
      "Overall scores are positive, but negative responses and qualitative feedback indicate a possible underlying concern.",
      {
        experience_score: m.experience_score,
        negative_pct: m.negative_pct,
        comment_count: commentCount,
      },
    );
  }
  if (questionScores.length >= 2) {
    const scores = questionScores.map((q) => q.score ?? 0);
    const highest = Math.max(...scores);
    const lowest = Math.min(...scores);
    const spread = highest - lowest;
    if (spread >= 25) {
      add(
        "question_score_spread",
        "medium",
        "There is a meaningful difference between the strongest and weakest question scores.",
        {
          highest_score: highest,
          lowest_score: lowest,
          spread,
        },
      );
    }
  }
  if (commentCount > 0) {
    add(
      "qualitative_evidence_available",
      "informational",
      "Anonymous qualitative feedback is available for interpretation.",
      {
        comment_count: commentCount,
      },
    );
  }
  return patterns;
}
