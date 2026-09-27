import type { ReactNode } from "react";
import { useEep } from "@/lib/eep/store";
import { EmptyState, LoadingState } from "./primitives";
import { Button } from "@/components/ui/button";
import type { PulseSummary } from "@/lib/eep/types";

// Renders loading / no-data states before pulse content.
export function PulseGate({ children }: { children: (p: PulseSummary) => ReactNode }) {
  const { loading, pulse, loaded, stepWeek } = useEep();
  if (loading) return <LoadingState />;
  if (!pulse)
    return (
      <EmptyState
        title={`No pulse results for Week ${loaded.week} yet`}
        body={`The ${loaded.explorationArea} pulse has not closed for this scope. No data is shown rather than zero.`}
      >
        <Button size="sm" variant="outline" onClick={() => stepWeek(0)}>Go to latest pulse</Button>
      </EmptyState>
    );
  return <>{children(pulse)}</>;
}
