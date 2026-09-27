/** Default Employee Pulse configuration from the n8n Config & Request Validation node. */

export interface ScoringType {
  valid: string[];
  map: Record<string, number>;
  polarity: "positive" | "neutral";
  contributes: boolean;
}

export interface EepConfig {
  weeks_total: number;
  min_response_threshold: number;
  thresholds: {
    low_score: number;
    high_negative_pct: number;
    high_neutral_pct: number;
    low_response_rate: number;
    deterioration_pts: number;
  };
  status_bands: {
    healthy: number;
    watch: number;
    attention: number;
  };
  scoring: {
    default_type: string;
    types: Record<string, ScoringType>;
  };
  action_deadline_days?: number;
  action_default_due_days?: number;
  deadline_days?: number;
  pulse_date?: string;
  pulse_publication_date?: string;
}

export interface Scope {
  department: string;
  lob: string;
  week: number;
  area: string;
  manager_id: string;
  pulse_date?: string;
  pulse_publication_date?: string;
  week_date?: string;
}

export const DEFAULT_CONFIG: EepConfig = {
  weeks_total: 16,
  min_response_threshold: 4,
  thresholds: {
    low_score: 55,
    high_negative_pct: 35,
    high_neutral_pct: 40,
    low_response_rate: 40,
    deterioration_pts: 8,
  },
  status_bands: {
    healthy: 75,
    watch: 60,
    attention: 45,
  },
  scoring: {
    default_type: "rating5",
    types: {
      rating5: {
        valid: ["1", "2", "3", "4", "5"],
        map: { "1": 0, "2": 25, "3": 50, "4": 75, "5": 100 },
        polarity: "positive",
        contributes: true,
      },
      yesno: {
        valid: ["yes", "no"],
        map: { yes: 100, no: 0 },
        polarity: "positive",
        contributes: true,
      },
      yes_sometimes_no: {
        valid: ["yes", "sometimes", "no"],
        map: { yes: 100, sometimes: 50, no: 0 },
        polarity: "positive",
        contributes: true,
      },
      categorical: { valid: [], map: {}, polarity: "neutral", contributes: false },
      opentext: { valid: [], map: {}, polarity: "neutral", contributes: false },
    },
  },
};

export const PROGRAMME_WEEKS = 16;

/** Survey cadence is every two weeks. Even weeks are not survey weeks. */
export function isSurveyCadenceWeek(week: number): boolean {
  return Number.isInteger(week) && week >= 1 && week <= PROGRAMME_WEEKS && week % 2 === 1;
}
