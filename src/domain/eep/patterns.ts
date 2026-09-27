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

  const weakQuestions = questionScores.filter((q) => (q.score ?? 100) < 60);
  if (weakQuestions.length >= 2) {
    const named = weakQuestions.map((q) => `${q.question_text} (${q.score})`).join("; ");
    add("multiple_weak_questions", "high", `More than one scored question is below 60: ${named}.`, {
      questions: weakQuestions.map((q) => ({
        question_id: q.question_id,
        question_text: q.question_text,
        score: q.score,
      })),
    });
  }

  if (m.negative_pct != null && m.negative_pct >= 50) {
    add(
      "concentrated_negative",
      "high",
      `Negative scored responses are ${m.negative_pct}% of scored answers.`,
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
      `Neutral scored responses are ${m.neutral_pct}% of scored answers.`,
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
      `The experience score is ${m.experience_score}, while negative scored responses are ${m.negative_pct}% and written comments are present.`,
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
      const highQ = questionScores.find((q) => (q.score ?? 0) === highest);
      const lowQ = questionScores.find((q) => (q.score ?? 0) === lowest);
      add(
        "question_score_spread",
        "medium",
        `${lowQ?.question_text ?? "One question"} scored ${lowest} and ${highQ?.question_text ?? "another question"} scored ${highest}.`,
        {
          highest_score: highest,
          lowest_score: lowest,
          spread,
          highest_question: highQ?.question_text ?? "",
          lowest_question: lowQ?.question_text ?? "",
        },
      );
    }
  }
  return patterns;
}
