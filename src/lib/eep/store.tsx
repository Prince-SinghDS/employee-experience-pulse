import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { DEFAULT_CONTEXT, MOCK_ACTIONS, MOCK_PULSES, SURVEY_WEEKS, LATEST_PULSE_WEEK, areaForWeek } from "./mock-data";
import type { ActionItem, PulseContext, PulseSummary } from "./types";

interface EepState {
  draft: PulseContext;
  setDraft: (patch: Partial<PulseContext>) => void;
  loaded: PulseContext;
  loading: boolean;
  pulse: PulseSummary | null;
  loadPulse: (ctx?: PulseContext) => void;
  stepWeek: (dir: -1 | 1 | 0) => void;
  actions: ActionItem[];
  saveAction: (id: string, patch: Partial<ActionItem>) => Promise<ActionItem>;
}

const Ctx = createContext<EepState | null>(null);

export function EepProvider({ children }: { children: ReactNode }) {
  const [draft, setDraftState] = useState<PulseContext>(DEFAULT_CONTEXT);
  const [loaded, setLoaded] = useState<PulseContext>(DEFAULT_CONTEXT);
  const [loading, setLoading] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [actions, setActions] = useState<ActionItem[]>(MOCK_ACTIONS);

  const setDraft = useCallback((patch: Partial<PulseContext>) => {
    setDraftState((d) => {
      const next = { ...d, ...patch };
      if (patch.week !== undefined) next.explorationArea = areaForWeek(patch.week) || next.explorationArea;
      return next;
    });
  }, []);

  // Mock fetch — replace with API call.
  const loadPulse = useCallback((ctx?: PulseContext) => {
    setLoading(true);
    setTimeout(() => {
      setLoaded(ctx ?? draftRef.current);
      setLoading(false);
    }, 650);
  }, []);


  const stepWeek = useCallback(
    (dir: -1 | 1 | 0) => {
      const idx = SURVEY_WEEKS.indexOf(draft.week as (typeof SURVEY_WEEKS)[number]);
      const week: number = dir === 0 ? LATEST_PULSE_WEEK : SURVEY_WEEKS[Math.min(Math.max(idx + dir, 0), SURVEY_WEEKS.length - 1)] ?? LATEST_PULSE_WEEK;
      const next = { ...draft, week, explorationArea: areaForWeek(week) };
      setDraftState(next);
      loadPulse(next);
    },
    [draft, loadPulse],
  );

  // Mock persistence — replace with API mutation.
  const saveAction = useCallback(
    (id: string, patch: Partial<ActionItem>) =>
      new Promise<ActionItem>((resolve) => {
        setTimeout(() => {
          let saved!: ActionItem;
          setActions((list) =>
            list.map((a) => {
              if (a.id !== id) return a;
              saved = { ...a, ...patch, updated: new Date().toISOString() };
              return saved;
            }),
          );
          setTimeout(() => resolve(saved), 0);
        }, 700);
      }),
    [],
  );

  const pulse = MOCK_PULSES[loaded.week] ?? null;

  return (
    <Ctx.Provider value={{ draft, setDraft, loaded, loading, pulse, loadPulse, stepWeek, actions, saveAction }}>
      {children}
    </Ctx.Provider>
  );
}

export function useEep() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useEep must be used within EepProvider");
  return v;
}
