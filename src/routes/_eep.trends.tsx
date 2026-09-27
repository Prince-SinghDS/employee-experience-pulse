import { createFileRoute } from "@tanstack/react-router";
import { GitCompareArrows } from "lucide-react";
import { useEep } from "@/lib/eep/store";
import {
  AiUnavailableNotice,
  EmptyState,
  LoadingState,
  NoBaselineState,
  PageHeader,
  Panel,
  PrivacyState,
  SectionHeader,
} from "@/components/eep/primitives";

export const Route = createFileRoute("/_eep/trends")({
  head: () => ({
    meta: [
      { title: "Trends — Employee Experience Pulse" },
      {
        name: "description",
        content: "Historical comparisons shown only when a valid comparable baseline exists.",
      },
      { property: "og:title", content: "Trends — Employee Experience Pulse" },
      {
        property: "og:description",
        content: "Conservative, like-for-like employee experience trends.",
      },
    ],
  }),
  component: Trends,
});

function Trends() {
  const { pulse, loading, loaded } = useEep();
  return (
    <>
      <PageHeader
        title="Employee Experience Trends"
        subtitle="Like-for-like comparisons only — same exploration area, comparable scope."
      />
      {loading ? (
        <LoadingState label="Checking for a comparable baseline…" />
      ) : !pulse ? (
        <EmptyState
          title={`No pulse results for Week ${loaded.week} yet`}
          body="Trends need a completed pulse for the selected scope."
        />
      ) : pulse.comparison.available ? (
        <Panel>
          <SectionHeader
            eyebrow="Comparable baseline available"
            title={`${loaded.explorationArea} · vs Week ${pulse.comparison.baselineWeek}`}
          />
          <p className="text-sm text-muted-foreground">{pulse.comparison.note}</p>
        </Panel>
      ) : (
        <Panel>
          <SectionHeader
            eyebrow={`Week ${loaded.week} · ${loaded.explorationArea}`}
            title="Historical comparison"
          />
          <NoBaselineState />
        </Panel>
      )}

      <div className="mt-8">
        <p className="eyebrow mb-3">Data state reference</p>
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel>
            <SectionHeader
              eyebrow="Comparable baseline available"
              title="How a valid comparison appears"
            />
            <div className="flex items-start gap-3 rounded-md border border-info/25 bg-info/5 p-4 text-sm">
              <GitCompareArrows className="mt-0.5 h-4 w-4 text-info" />
              <p className="text-muted-foreground">
                When the same exploration area has been pulsed before for a comparable scope, the
                change will be shown here with its baseline week. No change is displayed otherwise.
              </p>
            </div>
          </Panel>
          <PrivacyState />
          <EmptyState />
          <Panel>
            <SectionHeader eyebrow="AI unavailable" title="Quantitative results still shown" />
            <AiUnavailableNotice />
          </Panel>
        </div>
      </div>
    </>
  );
}
