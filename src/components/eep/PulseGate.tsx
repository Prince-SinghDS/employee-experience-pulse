import type { ReactNode } from "react";
import { useEep } from "@/lib/eep/store";
import { EmptyState, LoadingState, PrivacyState } from "./primitives";
import { Button } from "@/components/ui/button";
import type { PulseSummary } from "@/lib/eep/types";

export function PulseGate({ children }: { children: (p: PulseSummary) => ReactNode }) {
  const { loading, view, loaded, stepWeek, error } = useEep();
  if (loading && !view) return <LoadingState />;
  if (loading) return <LoadingState />;
  if (error && view?.state === "error") {
    return <EmptyState title="Pulse could not be loaded" body={error} />;
  }
  if (!view || view.state === "no_data") {
    return (
      <EmptyState
        title={`No survey results for Week ${loaded.week}`}
        body={
          view?.message ||
          "No survey was scheduled or no responses exist for this week. This is not shown as zero."
        }
      >
        <Button size="sm" variant="outline" onClick={() => stepWeek(0)}>
          Go to latest pulse
        </Button>
      </EmptyState>
    );
  }
  if (view.state === "insufficient") {
    return <PrivacyState body={view.message} />;
  }
  if (view.state === "error" || !view.summary) {
    return (
      <EmptyState title="Pulse could not be loaded" body={view.message || error || "Try again."} />
    );
  }
  return <>{children(view.summary)}</>;
}
