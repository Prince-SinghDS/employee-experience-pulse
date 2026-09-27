// EEP UI contracts. These shapes are what the backend/API should return.
// No calculations happen in the frontend — values are rendered as provided.

export type ActionStatus = "To Do" | "In Progress" | "Blocked" | "Completed" | "Dismissed";
export type Priority = "Critical" | "High" | "Medium" | "Low";
export type SignalTone = "positive" | "attention" | "critical" | "neutral";

export interface PulseContext {
  department: string;
  lob: string;
  manager: string;
  week: number;
  explorationArea: string;
}

export interface Signal {
  title: string;
  description: string;
  tone: SignalTone;
}

export interface Theme {
  title: string;
  description: string;
  mentions?: number;
  tone?: SignalTone;
}

export interface QuestionSignal {
  question: string;
  type: "scale" | "open_text";
  responses: number;
  score: number | null; // null => no numerical score
  scaleMax?: number;
}

export interface Recommendation {
  id: string;
  title: string;
  priority: Priority;
  sourceWeek: number;
  explorationArea: string;
  evidence: string;
}

export interface PulseSummary {
  context: PulseContext;
  experienceScore: number | null;
  scoreScale: number;
  responses: number | null;
  responseRate: number | null; // percentage as provided by backend
  programmeWeek: number;
  programmeLength: number;
  status: string;
  confidence: "High" | "Moderate" | "Low";
  comparison: { available: false } | { available: true; baselineWeek: number; note: string };
  privacyProtected: boolean;
  aiAvailable: boolean;
  readout: { overall: string; concern: string; positive: string; changed?: string };
  keySignals: Signal[];
  whatWeHeard: string;
  themes: Theme[];
  working: string[];
  attention: { text: string; critical?: boolean }[];
  sentiment: { positive: number; neutral: number; negative: number };
  recommendations: Recommendation[];
  questions: QuestionSignal[];
  patterns: { label: string; detail: string }[];
  interpretation: string;
}

export interface ActionItem {
  id: string;
  title: string;
  priority: Priority;
  status: ActionStatus;
  explorationArea: string;
  sourceWeek: number;
  due: string; // ISO date
  updated: string; // ISO datetime
  source: string;
  whyItMatters: string;
  evidence: string[];
  approach: string[];
  notes: string;
  assignedToMe: boolean;
}

export interface JourneyWeek {
  week: number;
  survey: boolean;
  explorationArea?: string;
}
