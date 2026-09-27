import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Circle, Radio } from "lucide-react";
import { PageHeader, Panel, EmptyState } from "@/components/eep/primitives";
import { useEep } from "@/lib/eep/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_eep/journey")({
  head: () => ({
    meta: [
      { title: "Journey — Employee Experience Pulse" },
      {
        name: "description",
        content: "The 16-week employee experience programme with pulses every two weeks.",
      },
      { property: "og:title", content: "Journey — Employee Experience Pulse" },
      { property: "og:description", content: "A 16-week employee experience journey." },
    ],
  }),
  component: Journey,
});

function Journey() {
  const { loaded, setDraft, loadPulse, draft, programme, loading } = useEep();
  const weeks = programme?.weeks ?? [];
  const latest = programme?.latestSurveyWeek ?? null;
  const total = programme?.totalWeeks ?? 16;
  const surveys = weeks.filter((w) => w.survey);
  const selected = weeks.find((w) => w.week === loaded.week);
  return (
    <>
      <PageHeader
        title="Employee Experience Programme"
        subtitle="A 16-week employee experience journey."
        right={
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-success" /> Available
            </span>
            <span className="flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-primary" /> Current
            </span>
            <span className="flex items-center gap-1.5">
              <Circle className="h-3.5 w-3.5" /> Upcoming
            </span>
          </div>
        }
      />

      <Panel className="mb-5">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Week {latest ?? "—"} of {total}
          </span>
          <span>
            {surveys.filter((s) => latest != null && s.week <= latest && s.hasData).length} of{" "}
            {surveys.length} pulses run
          </span>
        </div>
        <div
          className="mt-3 grid gap-1"
          style={{ gridTemplateColumns: `repeat(${total}, minmax(0,1fr))` }}
        >
          {weeks.map((w) => (
            <div
              key={w.week}
              title={`Week ${w.week}`}
              className={cn(
                "h-2 rounded-sm",
                !w.survey
                  ? "bg-muted/60"
                  : w.week === latest
                    ? "bg-primary"
                    : latest != null && w.week < latest
                      ? "bg-success/70"
                      : "bg-border",
              )}
            />
          ))}
        </div>
      </Panel>

      {selected && !selected.survey && (
        <div className="mb-5">
          <EmptyState
            title={`Week ${selected.week} is not a survey week`}
            body="No survey was scheduled. This week is not treated as zero, negative feedback, or a missed response."
          />
        </div>
      )}

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {weeks.map((w) => {
          if (!w.survey)
            return (
              <li key={w.week}>
                <button
                  onClick={() => {
                    const next = { ...draft, week: w.week, explorationArea: "No survey scheduled" };
                    setDraft(next);
                    void loadPulse(next);
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg border border-dashed border-border/70 px-4 py-3 text-left",
                    loaded.week === w.week && "border-primary/50",
                  )}
                >
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">
                    Week {w.week}
                  </span>
                  <span className="text-xs text-muted-foreground/80">
                    Between pulses · No survey scheduled
                  </span>
                </button>
              </li>
            );
          const state =
            w.week === latest
              ? "current"
              : latest != null && w.week < latest
                ? "available"
                : "upcoming";
          const viewing = loaded.week === w.week;
          return (
            <li key={w.week}>
              <button
                disabled={loading}
                onClick={() => {
                  const next = { ...draft, week: w.week, explorationArea: w.explorationArea || "" };
                  setDraft(next);
                  void loadPulse(next);
                }}
                className={cn(
                  "w-full rounded-lg border bg-card p-4 text-left transition-colors hover:border-primary/50",
                  state === "current"
                    ? "border-primary/60 shadow-[inset_0_0_0_1px_var(--color-primary)]"
                    : "border-border",
                  state === "upcoming" && "opacity-70",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold tabular-nums text-foreground">
                    Week {w.week}
                  </span>
                  {state === "current" ? (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-primary">
                      <Radio className="h-3.5 w-3.5" /> Current pulse
                    </span>
                  ) : state === "available" ? (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-success">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Available
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Circle className="h-3.5 w-3.5" /> Upcoming
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-foreground">{w.explorationArea}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {viewing
                    ? "Currently viewing"
                    : state === "upcoming"
                      ? "Pulse scheduled"
                      : w.hasData
                        ? `Score ${w.experienceScore ?? "—"} · ${w.responseCount ?? 0} responses`
                        : "No responses"}
                </p>
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}
