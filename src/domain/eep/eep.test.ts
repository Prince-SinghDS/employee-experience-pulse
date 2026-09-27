import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { applyMutation, calculateDueDate, runActionEngine, type ActionRecord } from "./actions.ts";
import { buildSurveyActions } from "./evidence-actions.ts";
import { sameFinding, validateQualitative, validateSynthesis } from "./ai.ts";
import { DEFAULT_CONFIG, isSurveyCadenceWeek, type Scope } from "./config.ts";
import { EepDb } from "./db.ts";
import { compareHistory } from "./historical.ts";
import { computeMetrics } from "./metrics.ts";
import { detectPatterns } from "./patterns.ts";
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
  assert.equal(odd.area, "Purpose & Psychological Safety");
  assert.equal(selectWeekTab(seed.sheets, 1).area, "Workload & Sustainable Pace");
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

test("survey actions follow real weeks, areas, and employee requests", () => {
  const actions = buildSurveyActions({
    sheets: seed.sheets,
    department: "Cross-Functional Tech & Operations",
    managerId: "Dr. Amy Farrah Fowler",
    now: new Date("2026-09-27T00:00:00.000Z"),
  });
  assert.ok(actions.length >= 8);
  const weeks = new Set(actions.map((action) => action.source_week));
  assert.deepEqual(
    [...weeks].sort((a, b) => Number(a) - Number(b)),
    [1, 3, 5, 7, 9, 11, 13, 15],
  );
  const blob = JSON.stringify(actions).toLowerCase();
  assert.equal(blob.includes("@"), false);
  assert.equal(blob.includes("chandler"), false);
  assert.equal(blob.includes("malformed"), false);
  assert.equal(blob.includes("data quality"), false);
  const week1 = actions.filter((action) => action.source_week === 1);
  assert.ok(week1.every((action) => action.exploration_area === "Workload & Sustainable Pace"));
  assert.ok(week1.some((action) => /sprint|priority/i.test(action.title)));
  for (let i = 0; i < week1.length; i++) {
    for (let j = i + 1; j < week1.length; j++) {
      assert.equal(week1[i]!.title === week1[j]!.title, false);
    }
  }
});

test("action generation rejects a different exploration area and a near-duplicate title", () => {
  const pulse = runDeterministic({ scope: scope(1), sheets: seed.sheets, snapshots: [] });
  assert.ok(pulse.metrics);
  const existing: ActionRecord = {
    action_id: "act_existing",
    source_week: 1,
    exploration_area: pulse.area,
    source_signal: "Shield core sprint tasks from mid-week priority shifts",
    evidence: "Employees described mid-sprint priority shifts.",
    title: "Shield core sprint tasks from mid-week priority shifts",
    description: "Protect the sprint from ad-hoc requests.",
    priority: "high",
    original_priority: "high",
    due_date: "2026-10-11",
    status: "To Do",
    department: scope(1).department,
    lob: "",
    manager_id: scope(1).manager_id,
    action_signature: "existing",
    manager_notes: "",
    created_at: "2026-09-27T00:00:00.000Z",
    updated_at: "2026-09-27T00:00:00.000Z",
    completed_at: "",
  };
  const result = runActionEngine({
    scope: { ...scope(1), area: pulse.area },
    metrics: pulse.metrics!,
    config: DEFAULT_CONFIG,
    existing: [existing],
    aiActions: [
      {
        title: "Audit the survey form",
        description: "Check malformed submissions.",
        exploration_area: "Data Quality & Infrastructure",
        source_signal: "invalid responses",
        evidence: "All responses were malformed.",
        suggested_priority: "high",
      },
      {
        title: "Shield sprint tasks from mid-week priority shifts",
        description: "Hold a boundary on ad-hoc work.",
        exploration_area: pulse.area,
        source_signal: "Ad-hoc requests during the sprint",
        evidence: "Employees said priority shifts push deliverables.",
        suggested_priority: "high",
      },
    ],
  });
  assert.equal(result.new_actions.length, 0);
  assert.equal(
    result.skipped_actions.some((item) => item.reason === "unrelated_exploration_area"),
    true,
  );
  assert.equal(result.surfaced_existing.length, 1);
  assert.equal(result.surfaced_existing[0]?.action_id, existing.action_id);
});

test("patterns do not dump weakest-question or qualitative-available metadata", () => {
  const pulse = runDeterministic({ scope: scope(1), sheets: seed.sheets, snapshots: [] });
  const patterns = detectPatterns({
    metrics: pulse.metrics!,
    safe_comments: pulse.safe_comments,
  });
  const types = patterns.map((pattern) => pattern.type);
  assert.equal(types.includes("weakest_question"), false);
  assert.equal(types.includes("strongest_positive"), false);
  assert.equal(types.includes("qualitative_evidence_available"), false);
});

test("synthesis keeps distinct manager fields and drops an invented count", () => {
  const result = validateSynthesis(
    JSON.stringify({
      executive_read: "Employees describe pace pressure from mid-sprint changes.",
      main_concern: "Mid-sprint priority changes disrupt planned work.",
      positive_signal: "Structured task lists help some people stay in control.",
      themes: [
        {
          title: "Priority changes",
          explanation: "Ad-hoc requests move sprint work.",
          evidence: "Comments describe unexpected leadership requests.",
          sentiment: "negative",
        },
        {
          title: "Priority shifts",
          explanation: "Ad-hoc requests move sprint work.",
          evidence: "Comments describe unexpected leadership requests.",
          sentiment: "negative",
        },
        {
          title: "Manual reporting",
          explanation: "Compliance reporting takes weekly time.",
          evidence: "Comments mention manual lab compliance checks.",
          sentiment: "negative",
        },
      ],
      needs_attention: [
        {
          signal: "Priority changes during active work",
          why_it_matters: "Planned work is harder to finish.",
          manager_consideration: "Review how urgent changes enter the sprint.",
        },
      ],
      whats_working: [
        "Structured task lists help some people stay in control.",
        "Daily lists keep work visible.",
      ],
      question_interpretations: [
        {
          question_id: "Q1 (Closed Metric)",
          interpretation: "Closed answers cluster around pressure.",
        },
        { question_id: "Not a question", interpretation: "Ignore me." },
      ],
    }),
    {
      comparable: false,
      evidence: {
        question_scores: [{ question_id: "Q1 (Closed Metric)", score: 53 }],
        response_count: 10,
      },
    },
  );
  assert.equal(result["_invalid"], false);
  assert.equal(result["synthesis_version"], 4);
  const themeTitles = (result["themes"] as { title: string }[]).map((theme) => theme.title);
  assert.deepEqual(themeTitles, ["Manual reporting"]);
  assert.equal(
    sameFinding("Mid-sprint priority changes", "Priority changes during the sprint"),
    true,
  );
  assert.equal(
    (result["whats_working"] as string[]).includes(
      "Structured task lists help some people stay in control.",
    ),
    false,
  );
  assert.equal((result["question_interpretations"] as { question_id: string }[]).length, 1);
  const invented = validateSynthesis(
    JSON.stringify({
      executive_read: "99% of employees are unhappy.",
      main_concern: "A concern.",
      positive_signal: "A positive.",
      themes: [],
      needs_attention: [],
      whats_working: [],
      question_interpretations: [],
    }),
    { comparable: false, evidence: { response_count: 10 } },
  );
  assert.equal(invented["executive_read"], "");
});

test("structured pulse view does not repeat the executive read in other sections", () => {
  const pulse = runDeterministic({ scope: scope(1), sheets: seed.sheets, snapshots: [] });
  const built = payloadFromDeterministic({
    pulse,
    ai: {
      qualitative: {
        themes: [],
        positive_signals: [],
        negative_signals: [],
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
        executive_read: "Pace is under pressure from changing priorities.",
        main_concern: "Mid-sprint changes disrupt planned work.",
        positive_signal: "Task lists help some people stay organised.",
        themes: [
          {
            title: "Manual reporting",
            explanation: "Reporting takes weekly time.",
            evidence: "Comments mention manual compliance checks.",
            sentiment: "negative",
          },
        ],
        needs_attention: [
          {
            signal: "Manual reporting load",
            why_it_matters: "It consumes weekly capacity.",
            manager_consideration: "Look at which reports are still manual.",
          },
        ],
        whats_working: ["Some people can self-pace outreach work."],
        question_interpretations: [],
        _invalid: false,
      },
    },
    existing: [],
    newActions: [],
  });
  const view = toPulseView(built.payload);
  assert.equal(view.summary?.whatWeHeard, "");
  assert.equal(view.summary?.interpretation, "");
  assert.equal(view.summary?.readout.overall.includes("changing priorities"), true);
  assert.equal(view.summary?.themes.length, 1);
  assert.equal(view.summary?.attention[0]?.description?.includes("weekly capacity"), true);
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
