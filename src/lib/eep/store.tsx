import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  getActions,
  getDashboard,
  getOptions,
  getProgramme,
  saveAction as saveActionApi,
} from "./api";
import type {
  ActionItem,
  AppOptions,
  ProgrammeView,
  PulseContext,
  PulseView,
  SessionUser,
} from "./types";

interface EepState {
  user: SessionUser | null;
  options: AppOptions | null;
  programme: ProgrammeView | null;
  draft: PulseContext;
  setDraft: (patch: Partial<PulseContext>) => void;
  loaded: PulseContext;
  loading: boolean;
  error: string | null;
  view: PulseView | null;
  pulse: PulseView["summary"];
  loadPulse: (ctx?: PulseContext) => Promise<void>;
  stepWeek: (dir: -1 | 1 | 0) => void;
  actions: ActionItem[];
  refreshActions: () => Promise<void>;
  saveAction: (id: string, patch: Partial<ActionItem>) => Promise<ActionItem>;
  ready: boolean;
}

const Ctx = createContext<EepState | null>(null);

const EMPTY: PulseContext = {
  department: "",
  lob: "All LOBs",
  manager: "",
  week: 1,
  explorationArea: "",
};

export function EepProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [options, setOptions] = useState<AppOptions | null>(null);
  const [programme, setProgramme] = useState<ProgrammeView | null>(null);
  const [draft, setDraftState] = useState<PulseContext>(EMPTY);
  const [loaded, setLoaded] = useState<PulseContext>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<PulseView | null>(null);
  const [actions, setActions] = useState<ActionItem[]>([]);
  const [ready, setReady] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const areaForWeek = useCallback((week: number) => {
    return (
      optionsRef.current?.surveyWeeks.find((w) => w.week === week)?.area ?? "No survey scheduled"
    );
  }, []);

  const refreshActions = useCallback(async () => {
    const rows = await getActions();
    setActions(rows);
  }, []);

  const loadPulse = useCallback(
    async (ctx?: PulseContext) => {
      const next = ctx ?? draftRef.current;
      setLoading(true);
      setError(null);
      try {
        const result = await getDashboard({
          data: {
            department: next.department,
            lob: next.lob,
            week: next.week,
            manager: next.manager,
          },
        });
        const resolved: PulseContext = {
          department: result.resolved.department,
          lob: result.resolved.lob || "All LOBs",
          manager: result.resolved.manager,
          week: result.resolved.week,
          explorationArea: result.resolved.explorationArea || areaForWeek(result.resolved.week),
        };
        setLoaded(resolved);
        setDraftState(resolved);
        setView(result);
        await refreshActions();
      } catch (err) {
        setError(err instanceof Error ? err.message : "The pulse could not be loaded.");
        setView({
          state: "error",
          message: "The pulse could not be loaded.",
          summary: null,
          aiAvailable: false,
        });
      } finally {
        setLoading(false);
      }
    },
    [areaForWeek, refreshActions],
  );

  const setDraft = useCallback(
    (patch: Partial<PulseContext>) => {
      setDraftState((d) => {
        const next = { ...d, ...patch };
        if (patch.week !== undefined) next.explorationArea = areaForWeek(patch.week);
        return next;
      });
    },
    [areaForWeek],
  );

  const stepWeek = useCallback(
    (dir: -1 | 1 | 0) => {
      const surveyWeeks = optionsRef.current?.surveyWeeks.map((w) => w.week) ?? [];
      const latest =
        programme?.latestSurveyWeek ?? surveyWeeks[surveyWeeks.length - 1] ?? draft.week;
      const idx = surveyWeeks.indexOf(draft.week);
      const week =
        dir === 0
          ? latest
          : (surveyWeeks[Math.min(Math.max(idx + dir, 0), surveyWeeks.length - 1)] ?? latest);
      const next = { ...draft, week, explorationArea: areaForWeek(week) };
      setDraftState(next);
      void loadPulse(next);
    },
    [areaForWeek, draft, loadPulse, programme?.latestSurveyWeek],
  );

  const saveAction = useCallback(async (id: string, patch: Partial<ActionItem>) => {
    const data: { id: string; status?: string; priority?: string; due?: string; notes?: string } = {
      id,
    };
    const status = patch.status && patch.status !== "Overdue" ? patch.status : patch.rawStatus;
    if (status) data.status = status;
    if (patch.priority) data.priority = patch.priority;
    if (patch.due) data.due = patch.due.slice(0, 10);
    if (patch.notes !== undefined) data.notes = patch.notes;
    const saved = await saveActionApi({ data });
    setActions((list) => list.map((a) => (a.id === id ? saved : a)));
    return saved;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const opts = await getOptions();
        if (cancelled) return;
        setUser(opts.user);
        setOptions(opts);
        const latest =
          opts.latestSurveyWeek ?? opts.surveyWeeks[opts.surveyWeeks.length - 1]?.week ?? 1;
        const area = opts.surveyWeeks.find((w) => w.week === latest)?.area ?? "";
        const initial: PulseContext = {
          department: opts.user.department,
          lob: opts.lobs[0] ? opts.lobs[0] : "All LOBs",
          manager: opts.user.manager,
          week: latest,
          explorationArea: area,
        };
        setDraftState(initial);
        const prog = await getProgramme({
          data: { department: initial.department, lob: initial.lob, manager: initial.manager },
        });
        if (cancelled) return;
        setProgramme(prog);
        setReady(true);
        setLoading(true);
        const result = await getDashboard({
          data: {
            department: initial.department,
            lob: initial.lob,
            week: latest,
            manager: initial.manager,
          },
        });
        if (cancelled) return;
        const resolved: PulseContext = {
          department: result.resolved.department,
          lob: result.resolved.lob || "All LOBs",
          manager: result.resolved.manager,
          week: result.resolved.week,
          explorationArea: result.resolved.explorationArea || area,
        };
        setLoaded(resolved);
        setDraftState(resolved);
        setView(result);
        const rows = await getActions();
        if (!cancelled) setActions(rows);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "The application could not be loaded.");
      } finally {
        if (!cancelled) {
          setLoading(false);
          setReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Ctx.Provider
      value={{
        user,
        options,
        programme,
        draft,
        setDraft,
        loaded,
        loading,
        error,
        view,
        pulse: view?.summary ?? null,
        loadPulse,
        stepWeek,
        actions,
        refreshActions,
        saveAction,
        ready,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useEep() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useEep must be used within EepProvider");
  return v;
}
