import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { applyMutation, calculateDueDate, runActionEngine, type ActionRecord } from "./actions.ts";
import { validateQualitative } from "./ai.ts";
import { DEFAULT_CONFIG, isSurveyCadenceWeek, type Scope } from "./config.ts";
import { EepDb } from "./db.ts";
import { compareHistory } from "./historical.ts";
import { computeMetrics } from "./metrics.ts";
import { applyPrivacy } from "./privacy.ts";
import { runDeterministic } from "./pipeline.ts";
import { loadSeed } from "./service.ts";
import { containsObjectObject } from "./text.ts";
import { latestSurveyWeek, selectWeekTab } from "./weeks.ts";
import { toPulseView } from "../../lib/eep/present.ts";
import { payloadFromDeterministic } from "./pipeline.ts";

const seed = loadSeed(path.join(process.cwd(), "data", "seed"));
const scope = (week: number): Scope => ({
  department: "Cross-Functional Tech & Operations",
  lob: "",
  week,
  area: "",
  manager_id: "Dr. Amy Farrah Fowler",
});

test("survey cadence is every two weeks and even weeks are not survey weeks", () => {
  assert.deepEqual([1, 2, 3, 4, 15, 16].map(isSurveyCadenceWeek), [
    true,
    false,
    true,
    false,
    true,
    false,
  ]);
  const even = selectWeekTab(seed.sheets, 4);
  assert.equal(even.selection_error, "no_survey_for_week");
  assert.equal(even.has_tab, "no");
  const odd = selectWeekTab(seed.sheets, 15);
  assert.equal(odd.has_tab, "yes");
  assert.equal(odd.area.length > 0, true);
});

test("latest available pulse is the last survey sheet with responses", () => {
  assert.equal(latestSurveyWeek(seed.sheets), 15);
});

test("non-survey weeks do not become zero scores", () => {
  const pulse = runDeterministic({ scope: scope(16), sheets: seed.sheets, snapshots: [] });
  assert.equal(pulse.has_week_data, false);
  assert.equal(pulse.metrics, null);
  const view = toPulseView(
    payloadFromDeterministic({ pulse, ai: null, existing: [], newActions: [] }).payload,
  );
  assert.equal(view.state, "no_data");
  assert.equal(view.summary, null);
  assert.match(view.message, /not a zero/i);
});

test("survey week produces a real score and does not expose employee identity", () => {
  const pulse = runDeterministic({ scope: scope(1), sheets: seed.sheets, snapshots: [] });
  assert.equal(pulse.metrics?.response_count, 10);
  assert.equal(typeof pulse.metrics?.experience_score, "number");
  assert.ok(
    (pulse.metrics?.experience_score ?? -1) >= 0 && (pulse.metrics?.experience_score ?? 101) <= 100,
  );
  const blob = JSON.stringify(pulse.safe_comments);
  assert.equal(blob.includes("@"), false);
  assert.equal(blob.toLowerCase().includes("chandler"), false);
  assert.equal(pulse.privacy?.meets_threshold, true);
  assert.equal(pulse.privacy?.employee_level_data_exposed, false);
});

test("privacy threshold suppresses qualitative data below 4 responses", () => {
  const gated = applyPrivacy({
    config: DEFAULT_CONFIG,
    respondent_count: 3,
    week_rows: [
      {
        week: 1,
        department: "d",
        lob: "",
        exploration_area: "Workload & Pace",
        question_id: "Q2",
        question_text: "Q2",
        response_type: "opentext",
        response_raw: "",
        comment: "secret comment",
      },
    ],
  });
  assert.equal(gated.privacy.suppressed, true);
  assert.equal(gated.privacy.meets_threshold, false);
  assert.deepEqual(gated.safe_comments, []);
  assert.equal(JSON.stringify(gated.safe_rows).includes("secret comment"), true);
});

test("historical comparison requires the same exploration area", () => {
  const current = runDeterministic({ scope: scope(15), sheets: seed.sheets, snapshots: [] });
  assert.equal(current.historical?.comparable, false);
  assert.match(current.historical?.note ?? "", /No comparable baseline/);

  const differentArea = compareHistory({
    scope: { week: 15, area: current.area, department: scope(15).department, lob: "" },
    metrics: current.metrics!,
    patterns: [],
    config: DEFAULT_CONFIG,
    snapshots: [
      {
        week_number: 1,
        exploration_area: "Workload & Pace",
        department: scope(15).department,
        lob: "",
        snapshot_json: { experience_score: 40 },
      },
    ],
  });
  assert.equal(differentArea.historical.comparable, false);

  const sameArea = compareHistory({
    scope: { week: 15, area: current.area, department: scope(15).department, lob: "" },
    metrics: current.metrics!,
    patterns: [],
    config: DEFAULT_CONFIG,
    snapshots: [
      {
        week_number: 1,
        exploration_area: current.area,
        department: scope(15).department,
        lob: "",
        snapshot_json: { experience_score: 40 },
      },
    ],
  });
  assert.equal(sameArea.historical.comparable, true);
  assert.equal(sameArea.historical.comparison?.baseline_week, 1);
  assert.equal(sameArea.historical.comparison?.baseline_score, 40);
  assert.equal(typeof sameArea.historical.comparison?.delta, "number");
});

test("action generation deduplicates open actions and keeps a stable id", () => {
  const pulse = runDeterministic({ scope: scope(1), sheets: seed.sheets, snapshots: [] });
  const draft = {
    title: "Formalize a blameless post-mortem",
    description: "Write a template that reviews the system, not the person.",
    exploration_area: pulse.area,
    source_signal: "blame in post-mortems",
    evidence: "Qualitative comments describe fear of public blame.",
    suggested_priority: "critical",
  };
  const first = runActionEngine({
    scope: { ...scope(1), area: pulse.area },
    metrics: pulse.metrics!,
    config: DEFAULT_CONFIG,
    aiActions: [draft, draft],
    existing: [],
    now: new Date("2026-09-01T00:00:00.000Z"),
  });
  assert.equal(first.new_actions.length, 1);
  assert.equal(
    first.skipped_actions.some((s) => s.reason === "duplicate_ai_action"),
    true,
  );
  const created = first.new_actions[0]!;
  assert.match(created.action_id, /^act_/);
  assert.equal(created.action_id.includes("|w1"), true);
  assert.equal(created.status, "To Do");
  assert.equal(["low", "medium", "high", "critical"].includes(created.priority), true);
  const second = runActionEngine({
    scope: { ...scope(1), area: pulse.area },
    metrics: pulse.metrics!,
    config: DEFAULT_CONFIG,
    aiActions: [draft],
    existing: [created],
  });
  assert.equal(second.new_actions.length, 0);
  assert.equal(second.surfaced_existing.length, 1);
  assert.equal(second.surfaced_existing[0]?.action_id, created.action_id);
});

test("due dates default to 14 days from the pulse date", () => {
  const due = calculateDueDate(
    { ...scope(1), pulse_date: "2026-09-01" },
    DEFAULT_CONFIG,
    new Date("2026-12-01T00:00:00.000Z"),
  );
  assert.equal(due, "2026-09-15");
});

test("action mutations persist status, priority, due date, notes, and completion", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "eep-"));
  const db = new EepDb(path.join(dir, "eep.sqlite"));
  const action: ActionRecord = {
    action_id: "act_test",
    source_week: 1,
    exploration_area: "Workload & Pace",
    source_signal: "pace",
    evidence: "evidence",
    title: "Limit ad-hoc requests",
    description: "Create an intake path.",
    priority: "Medium",
    original_priority: "medium",
    due_date: "2026-10-01",
    status: "To Do",
    department: "Cross-Functional Tech & Operations",
    lob: "",
    manager_id: "Dr. Amy Farrah Fowler",
    action_signature: "sig",
    manager_notes: "",
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-09-01T00:00:00.000Z",
    completed_at: "",
  };
  db.upsertAction(action);
  const steps: { op: string; value?: string; note?: string }[] = [
    { op: "status", value: "In Progress" },
    { op: "priority", value: "High" },
    { op: "due_date", value: "2026-10-20" },
    { op: "note", note: "Discussed with the team" },
    { op: "complete" },
  ];
  let current = action;
  for (const step of steps) {
    const result = applyMutation({
      existing: current,
      op: step.op,
      value: step.value,
      note: step.note,
      manager_id: action.manager_id,
      today: "2026-09-27",
    });
    assert.equal(result.ok, true);
    if (result.ok && result.apply) {
      db.upsertAction(result.resulting);
      current = result.resulting;
    }
  }
  db.close();
  const reopened = new EepDb(path.join(dir, "eep.sqlite"));
  const stored = reopened.getAction("act_test");
  assert.equal(stored?.status, "Completed");
  assert.equal(stored?.priority, "High");
  assert.equal(stored?.due_date, "2026-10-20");
  assert.equal(stored?.manager_notes, "Discussed with the team");
  assert.ok(stored?.completed_at);
  reopened.close();
});

test("invalid AI output is rejected", () => {
  const bad = validateQualitative("not json");
  assert.equal(bad["_invalid"], true);
  assert.deepEqual(bad["themes"], []);
});

test("presentation never emits [object Object]", () => {
  const pulse = runDeterministic({ scope: scope(15), sheets: seed.sheets, snapshots: [] });
  const built = payloadFromDeterministic({
    pulse,
    ai: {
      qualitative: {
        themes: [
          {
            theme: "Blame in reviews",
            evidence_summary: "Comments describe public blame.",
            sentiment: "negative",
          },
        ],
        positive_signals: ["Comfort speaking up"],
        negative_signals: [{ text: "Fear of blame" }],
        friction_points: [],
        recurring_concerns: [],
        _invalid: false,
      },
      longitudinal: {
        baseline_available: false,
        recurring_issues: [],
        recurring_themes: [],
        persistent_signals: [],
        valid_patterns: [],
        _invalid: false,
      },
      actions: { actions: [], _invalid: false },
      executive: {
        what_we_heard: "People can speak up.",
        what_it_means: "Safety is present with a review concern.",
        what_is_working: ["Open debate"],
        needs_attention: ["Post-mortem tone"],
        what_you_should_do: [],
        top_signals: [
          { title: "Review tone", severity: "high", explanation: "Comments mention blame." },
        ],
        _invalid: false,
      },
    },
    existing: [],
    newActions: [],
  });
  const view = toPulseView(built.payload);
  assert.equal(view.state, "ok");
  assert.equal(containsObjectObject(view.summary), false);
  assert.equal(JSON.stringify(view).includes("[object Object]"), false);
});

test("metrics do not score an empty closed answer as zero sentiment by inventing a value", () => {
  const metrics = computeMetrics({
    config: DEFAULT_CONFIG,
    safe_rows: [],
    respondent_count: 0,
    eligible_count: null,
    malformed_count: 0,
    all_rows_length: 0,
  });
  assert.equal(metrics.experience_score, null);
  assert.equal(metrics.scoring_available, false);
});
