import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppShell } from "@/components/eep/AppShell";
import { EepProvider } from "@/lib/eep/store";

export const Route = createFileRoute("/_eep")({
  component: EepLayout,
});

function EepLayout() {
  return (
    <EepProvider>
      <AppShell>
        <Outlet />
      </AppShell>
    </EepProvider>
  );
}
