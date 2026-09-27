// MOCK DATA — replace with API responses. Values are illustrative only.
import type { ActionItem, JourneyWeek, PulseSummary } from "./types";

export const SURVEY_WEEKS = [1, 3, 5, 7, 9, 11, 13, 15] as const;
export const PROGRAMME_LENGTH = 16;

export const EXPLORATION_AREAS = [
  "Workload & Sustainable Pace",
  "Manager Trust & Support",
  "Direction & Clarity",
  "Environment & Tools Friction",
  "Fairness & Voice",
  "Team & Belonging",
  "Growth & Recognition",
  "Purpose & Psychological Safety",
];

// Demo schedule (backend will supply the real one).
const SCHEDULE: Record<number, string> = {
  1: "Purpose & Psychological Safety",
  3: "Workload & Sustainable Pace",
  5: "Manager Trust & Support",
  7: "Direction & Clarity",
  9: "Environment & Tools Friction",
  11: "Fairness & Voice",
  13: "Team & Belonging",
  15: "Growth & Recognition",
};

export const JOURNEY: JourneyWeek[] = Array.from({ length: PROGRAMME_LENGTH }, (_, i) => {
  const week = i + 1;
  return SCHEDULE[week] ? { week, survey: true, explorationArea: SCHEDULE[week] } : { week, survey: false };
});

export const areaForWeek = (w: number) => SCHEDULE[w] ?? "";

export const DEPARTMENTS = ["Cross-Functional Tech & Operations", "Product & Design", "Customer Success"];
export const LOBS = ["All LOBs", "Platform Engineering", "Data & Analytics", "Service Operations"];
export const MANAGERS = ["Dr. Amy Farrah Fowler", "Leonard Hofstadter", "Bernadette Rostenkowski"];

export const DEFAULT_CONTEXT = {
  department: "Cross-Functional Tech & Operations",
  lob: "All LOBs",
  manager: "Dr. Amy Farrah Fowler",
  week: 1,
  explorationArea: "Purpose & Psychological Safety",
};

// Latest available pulse in the demo.
export const LATEST_PULSE_WEEK = 1;

export const MOCK_PULSES: Record<number, PulseSummary> = {
  1: {
    context: DEFAULT_CONTEXT,
    experienceScore: 3.9,
    scoreScale: 5,
    responses: 42,
    responseRate: 78,
    programmeWeek: 1,
    programmeLength: PROGRAMME_LENGTH,
    status: "Pulse complete",
    confidence: "High",
    comparison: { available: false },
    privacyProtected: false,
    aiAvailable: true,
    readout: {
      overall: "Psychological safety is a genuine strength — people speak up and debate openly.",
      concern: "Post-mortems and research reviews are perceived as blame-oriented.",
      positive: "Leadership is recognised for fostering a safe environment for technical trade-offs.",
    },
    keySignals: [
      {
        title: "Fear of blame in post-mortems",
        description: "Feedback indicates concern about public blame in post-mortems and that experimental failure is penalised.",
        tone: "attention",
      },
      {
        title: "Need for customer impact visibility",
        description: "A recurring request for more visibility into end-user stories and customer outcomes.",
        tone: "attention",
      },
      {
        title: "Comfort speaking up",
        description: "Employees report a high level of comfort raising concerns and challenging ideas.",
        tone: "positive",
      },
    ],
    whatWeHeard:
      "Employees describe a strong foundation of psychological safety: they feel comfortable speaking up and engaging in open debate. The clearest tension sits around post-mortems and research reviews, where a blame-oriented tone is discouraging experimentation. People also want a clearer line of sight between their daily work and its impact on end-users and the business.",
    themes: [
      { title: "Open communication is the norm", description: "Healthy debate on technical trade-offs is widely valued.", mentions: 18, tone: "positive" },
      { title: "Connecting work to impact", description: "Desire for a stronger link between daily tasks and organisational outcomes.", mentions: 11, tone: "neutral" },
      { title: "Blame in reviews", description: "Post-mortems and research reviews feel punitive rather than learning-focused.", mentions: 9, tone: "attention" },
    ],
    working: [
      "High level of comfort in speaking up and raising concerns.",
      "Healthy culture of open debate regarding technical trade-offs.",
      "Recognition of leadership fostering a safe environment.",
    ],
    attention: [
      { text: "Fear of public blame during post-mortem processes and research reviews." },
      { text: "Lack of clear line-of-sight for some roles on the impact of their work on end-users or revenue." },
    ],
    sentiment: { positive: 55, neutral: 25, negative: 20 },
    recommendations: [
      {
        id: "r1",
        title: "Reframe post-mortems as blameless learning reviews",
        priority: "High",
        sourceWeek: 1,
        explorationArea: "Purpose & Psychological Safety",
        evidence: "Multiple comments reference fear of being singled out when experiments fail.",
      },
      {
        id: "r2",
        title: "Share monthly customer impact stories with the team",
        priority: "Medium",
        sourceWeek: 1,
        explorationArea: "Purpose & Psychological Safety",
        evidence: "Employees ask for visibility into how their work affects end-users.",
      },
      {
        id: "r3",
        title: "Publicly recognise constructive dissent in team forums",
        priority: "Low",
        sourceWeek: 1,
        explorationArea: "Purpose & Psychological Safety",
        evidence: "Open debate is a strength worth reinforcing.",
      },
    ],
    questions: [
      { question: "I feel safe to speak up and raise concerns", type: "scale", responses: 42, score: 4.4, scaleMax: 5 },
      { question: "Mistakes are treated as learning opportunities", type: "scale", responses: 41, score: 3.1, scaleMax: 5 },
      { question: "I understand how my work impacts our customers", type: "scale", responses: 42, score: 3.4, scaleMax: 5 },
      { question: "My ideas are valued, even when they challenge the status quo", type: "scale", responses: 40, score: 4.1, scaleMax: 5 },
      { question: "What would make it easier to take smart risks?", type: "open_text", responses: 27, score: null },
      { question: "Anything else you'd like to share?", type: "open_text", responses: 14, score: null },
    ],
    patterns: [
      { label: "Safe in the room, cautious in reviews", detail: "Day-to-day safety is high, but formal review settings reduce willingness to share failure." },
      { label: "Purpose is felt, not seen", detail: "People believe in the mission but lack concrete evidence of their own impact." },
    ],
    interpretation:
      "Protect the open-debate culture while redesigning review rituals. A visible, leader-led shift to blameless post-mortems is likely to have the strongest effect on this pulse's main concern.",
  },
};

const iso = (d: number) => new Date(Date.UTC(2026, 8, d)).toISOString();

export const MOCK_ACTIONS: ActionItem[] = [
  {
    id: "a1",
    title: "Reframe post-mortems as blameless learning reviews",
    priority: "High",
    status: "In Progress",
    explorationArea: "Purpose & Psychological Safety",
    sourceWeek: 1,
    due: iso(30),
    updated: iso(24),
    source: "Pulse recommendation",
    whyItMatters: "Fear of blame is suppressing experimentation and honest reporting of failures.",
    evidence: [
      "Fear of blame in post-mortems surfaced as a top key signal.",
      "Theme: post-mortems and research reviews feel punitive.",
    ],
    approach: [
      "Adopt a blameless post-mortem template focused on systems, not people.",
      "Open the next review by sharing a leader's own recent mistake.",
      "Close each review with a single learning to carry forward.",
    ],
    notes: "",
    assignedToMe: true,
  },
  {
    id: "a2",
    title: "Share monthly customer impact stories with the team",
    priority: "Medium",
    status: "To Do",
    explorationArea: "Purpose & Psychological Safety",
    sourceWeek: 1,
    due: iso(14 + 20),
    updated: iso(22),
    source: "Pulse recommendation",
    whyItMatters: "Employees want to see how their daily work affects end-users and company success.",
    evidence: ["Recurring request for visibility into end-user stories."],
    approach: ["Invite a customer success lead to the monthly all-hands.", "Tag shipped work with the customer outcome it enabled."],
    notes: "",
    assignedToMe: true,
  },
  {
    id: "a3",
    title: "Publicly recognise constructive dissent in team forums",
    priority: "Low",
    status: "To Do",
    explorationArea: "Purpose & Psychological Safety",
    sourceWeek: 1,
    due: iso(28),
    updated: iso(21),
    source: "Pulse recommendation",
    whyItMatters: "Open debate is a strength; reinforcing it helps protect it.",
    evidence: ["Healthy culture of open debate regarding technical trade-offs."],
    approach: ["Call out a well-argued challenge in each weekly sync."],
    notes: "",
    assignedToMe: false,
  },
  {
    id: "a4",
    title: "Clarify decision owners for research review sign-off",
    priority: "High",
    status: "Blocked",
    explorationArea: "Purpose & Psychological Safety",
    sourceWeek: 1,
    due: iso(20),
    updated: iso(19),
    source: "Manager-created",
    whyItMatters: "Unclear sign-off contributes to anxiety in research reviews.",
    evidence: ["Concerns regarding blame-oriented culture in research reviews."],
    approach: ["Agree a RACI with research leads.", "Publish it in the team handbook."],
    notes: "Waiting on research lead availability.",
    assignedToMe: true,
  },
  {
    id: "a5",
    title: "Run a team retro on review rituals",
    priority: "Critical",
    status: "To Do",
    explorationArea: "Purpose & Psychological Safety",
    sourceWeek: 1,
    due: iso(18),
    updated: iso(17),
    source: "Pulse recommendation",
    whyItMatters: "Co-designing new rituals builds ownership and trust.",
    evidence: ["Post-mortems were the most frequently cited friction point."],
    approach: ["Timebox 45 minutes.", "Use anonymous input before discussion."],
    notes: "",
    assignedToMe: true,
  },
  {
    id: "a6",
    title: "Introduce a 'what we learned' slot in sprint reviews",
    priority: "Medium",
    status: "Completed",
    explorationArea: "Purpose & Psychological Safety",
    sourceWeek: 1,
    due: iso(15),
    updated: iso(15),
    source: "Pulse recommendation",
    whyItMatters: "Normalises learning from failure in a routine setting.",
    evidence: ["Mistakes are treated as learning opportunities — lower-scoring question."],
    approach: ["Add a standing 5-minute agenda item."],
    notes: "Rolled out across both squads.",
    assignedToMe: false,
  },
];

// Demo "today" for overdue display. Backend should supply overdue flags.
export const DEMO_TODAY = iso(26);
