import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/eep/AppShell";
import { getSessionUser } from "@/lib/eep/api";
import { EepProvider } from "@/lib/eep/store";

export const Route = createFileRoute("/_eep")({
  beforeLoad: async () => {
    const user = await getSessionUser();
    if (!user) throw redirect({ to: "/" });
  },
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
