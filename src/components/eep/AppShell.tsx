import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  LayoutGrid,
  Lightbulb,
  ListChecks,
  Route as RouteIcon,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Menu,
  LogOut,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { EepMark } from "./primitives";
import { useEep } from "@/lib/eep/store";
import { logout } from "@/lib/eep/api";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/overview", label: "Overview", icon: LayoutGrid },
  { to: "/insights", label: "Insights", icon: Lightbulb },
  { to: "/actions", label: "Action Center", icon: ListChecks },
  { to: "/journey", label: "Journey", icon: RouteIcon },
  { to: "/trends", label: "Trends", icon: TrendingUp },
] as const;

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { loaded, programme, user } = useEep();
  const navigate = useNavigate();
  const total = programme?.totalWeeks ?? 16;
  const current = loaded.week || programme?.latestSurveyWeek || 1;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <EepMark />
        <div className="leading-tight">
          <p className="text-sm font-semibold text-sidebar-accent-foreground">
            Employee Experience
          </p>
          <p className="text-sm font-semibold text-info">Pulse</p>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 px-3">
        {NAV.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
            activeProps={{
              className:
                "bg-sidebar-accent text-sidebar-accent-foreground font-medium shadow-[inset_2px_0_0_var(--color-primary)]",
            }}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        ))}
      </nav>
      <div className="m-3 rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-3">
        <p className="eyebrow">Programme</p>
        <p className="mt-1 text-sm font-semibold text-sidebar-accent-foreground">
          Week {current} / {total}
        </p>
        <p className="truncate text-xs text-muted-foreground">{loaded.explorationArea}</p>
      </div>
      <div className="flex items-center justify-between border-t border-sidebar-border px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-sidebar-accent-foreground">
            {user?.manager || loaded.manager}
          </p>
          <p className="text-[11px] text-muted-foreground">Manager</p>
        </div>
        <button
          className="rounded p-1.5 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
          aria-label="Sign out"
          onClick={() => {
            void logout().then(() => navigate({ to: "/" }));
          }}
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  options,
  onChange,
  className,
  render,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
  className?: string;
  render?: (v: string) => string;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="eyebrow !text-[10px]">{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-9 bg-background/60 text-[13px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {render ? render(o) : o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

export function ContextFilterBar() {
  const { draft, setDraft, loadPulse, stepWeek, loading, loaded, options } = useEep();
  const surveyWeeks = options?.surveyWeeks.map((w) => w.week) ?? [];
  const idx = surveyWeeks.indexOf(draft.week);
  const dirty = JSON.stringify(draft) !== JSON.stringify(loaded);
  const departments = options?.departments.length
    ? options.departments
    : [draft.department].filter(Boolean);
  const lobs = options?.lobs.length ? options.lobs : ["All LOBs"];
  const managers = options?.managers.length ? options.managers : [draft.manager].filter(Boolean);
  const weekArea =
    options?.surveyWeeks.find((week) => week.week === draft.week)?.area || draft.explorationArea;
  const areaOptions = weekArea ? [weekArea] : [];
  const weeks = (options?.surveyWeeks ?? []).map((week) => String(week.week));
  if (!options || !draft.department) {
    return (
      <div className="border-b border-border px-4 py-4 text-sm text-muted-foreground md:px-8">
        Loading programme…
      </div>
    );
  }
  return (
    <div className="border-b border-border bg-card/60 px-4 py-3 backdrop-blur md:px-8">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-[1.4fr_1fr_1.2fr_minmax(110px,0.8fr)_1.4fr_auto]">
        <Field
          label="Department"
          value={draft.department}
          options={departments}
          onChange={(v) => setDraft({ department: v })}
          className="col-span-2 md:col-span-1"
        />
        <Field
          label="LOB"
          value={draft.lob || "All LOBs"}
          options={lobs}
          onChange={(v) => setDraft({ lob: v })}
        />
        <Field
          label="Manager"
          value={draft.manager}
          options={managers}
          onChange={(v) => setDraft({ manager: v })}
        />
        <Field
          label="Week"
          value={String(draft.week)}
          options={weeks}
          render={(v) => {
            const match = options.surveyWeeks.find((week) => String(week.week) === v);
            return match ? `Week ${v} · ${match.area}` : `Week ${v}`;
          }}
          onChange={(v) => setDraft({ week: Number(v) })}
        />
        <Field
          label="Exploration area"
          value={draft.explorationArea}
          options={areaOptions}
          onChange={(v) => setDraft({ explorationArea: v })}
          className="col-span-2 md:col-span-1"
        />
        <div className="col-span-2 flex items-end gap-2 md:col-span-3 xl:col-span-1">
          <div className="flex h-9 overflow-hidden rounded-md border border-input">
            <button
              className="px-2 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
              disabled={idx <= 0 || loading}
              onClick={() => stepWeek(-1)}
              aria-label="Previous survey week"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              className="border-x border-input px-2.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={() => stepWeek(0)}
              disabled={loading}
              title="Jump to latest pulse"
            >
              <RotateCcw className="mr-1 inline h-3 w-3" />
              Current
            </button>
            <button
              className="px-2 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
              disabled={idx < 0 || idx >= surveyWeeks.length - 1 || loading}
              onClick={() => stepWeek(1)}
              aria-label="Next survey week"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Button
            size="sm"
            className="h-9 flex-1 xl:flex-none"
            onClick={() => loadPulse()}
            disabled={loading}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Load Pulse
            {dirty && !loading && (
              <span className="ml-1 h-1.5 w-1.5 rounded-full bg-primary-foreground" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { loaded } = useEep();
  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
        <SidebarBody />
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-64 border-sidebar-border bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarBody onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              className="rounded p-1.5 text-muted-foreground hover:bg-accent lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="truncate text-xs text-muted-foreground">
              Viewing <span className="font-medium text-foreground">Week {loaded.week}</span>
              <span className="mx-1.5 text-border">/</span>
              <span className="text-foreground">{loaded.explorationArea}</span>
              <span className="mx-1.5 hidden text-border sm:inline">/</span>
              <span className="hidden sm:inline">
                {loaded.department} · {loaded.lob}
              </span>
            </p>
          </div>
          <span className="hidden shrink-0 rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground md:inline">
            Live pulse
          </span>
        </header>
        <ContextFilterBar />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
