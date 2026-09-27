import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, X, ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PageHeader,
  PriorityBadge,
  StatusBadge,
  EmptyState,
  fmtDate,
  fmtDateTime,
} from "@/components/eep/primitives";
import { ActionDrawer } from "@/components/eep/ActionDrawer";
import { useEep } from "@/lib/eep/store";
import type { ActionItem } from "@/lib/eep/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_eep/actions")({
  head: () => ({
    meta: [
      { title: "Action Center — Employee Experience Pulse" },
      {
        name: "description",
        content: "Turn employee experience signals into tracked manager actions.",
      },
      { property: "og:title", content: "Action Center — Employee Experience Pulse" },
      {
        property: "og:description",
        content: "Track, prioritise and complete manager actions from pulse insights.",
      },
    ],
  }),
  component: ActionCenter,
});

const isOverdue = (a: ActionItem) => a.status === "Overdue";
const isOpen = (a: ActionItem) => a.status !== "Completed" && a.status !== "Dismissed";
const PAGE_SIZE = 10;

const TABS = [
  { k: "attention", label: "My Attention", fn: (a: ActionItem) => a.assignedToMe && isOpen(a) },
  { k: "open", label: "All Open", fn: isOpen },
  { k: "progress", label: "In Progress", fn: (a: ActionItem) => a.status === "In Progress" },
  { k: "blocked", label: "Blocked", fn: (a: ActionItem) => a.status === "Blocked" },
  { k: "overdue", label: "Overdue", fn: isOverdue },
  { k: "completed", label: "Completed", fn: (a: ActionItem) => a.status === "Completed" },
] as const;

const ALL = "__all";
const PRI_ORDER = { Critical: 0, High: 1, Medium: 2, Low: 3 };

function FilterSelect({
  value,
  onChange,
  placeholder,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  options: { v: string; l: string }[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        className={cn(
          "h-9 w-full text-[13px] sm:w-auto sm:min-w-[130px]",
          value !== ALL && "border-primary/50 text-foreground",
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{placeholder}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.v} value={o.v}>
            {o.l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ActionCenter() {
  const { actions, options } = useEep();
  const areas = options?.explorationAreas.length
    ? options.explorationAreas
    : [...new Set(actions.map((a) => a.explorationArea))];
  const weeks = [
    ...new Set([
      ...(options?.surveyWeeks.map((w) => w.week) ?? []),
      ...actions.map((a) => a.sourceWeek),
    ]),
  ].sort((a, b) => a - b);
  const [tab, setTab] = useState<string>("open");
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(ALL);
  const [priority, setPriority] = useState(ALL);
  const [area, setArea] = useState(ALL);
  const [week, setWeek] = useState(ALL);
  const [due, setDue] = useState(ALL);
  const [sort, setSort] = useState("updated");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = actions.find((a) => a.id === selectedId) ?? null;

  const counts = {
    Open: actions.filter(isOpen).length,
    "To Do": actions.filter((a) => a.rawStatus === "To Do").length,
    "In Progress": actions.filter((a) => a.status === "In Progress").length,
    Blocked: actions.filter((a) => a.status === "Blocked").length,
    Overdue: actions.filter(isOverdue).length,
    Completed: actions.filter((a) => a.status === "Completed").length,
  };

  const rows = useMemo(() => {
    const tf = TABS.find((t) => t.k === tab)!.fn;
    const list = actions.filter(
      (a) =>
        tf(a) &&
        (!q || a.title.toLowerCase().includes(q.toLowerCase())) &&
        (status === ALL || a.status === status) &&
        (priority === ALL || a.priority === priority) &&
        (area === ALL || a.explorationArea === area) &&
        (week === ALL || a.sourceWeek === Number(week)) &&
        (due === ALL || (due === "overdue" ? isOverdue(a) : !isOverdue(a))),
    );
    return [...list].sort((a, b) =>
      sort === "due"
        ? a.due.localeCompare(b.due)
        : sort === "priority"
          ? PRI_ORDER[a.priority] - PRI_ORDER[b.priority]
          : b.updated.localeCompare(a.updated),
    );
  }, [actions, tab, q, status, priority, area, week, due, sort]);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const visible = rows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const anyFilter = q || [status, priority, area, week, due].some((v) => v !== ALL);
  const clear = () => {
    setQ("");
    setStatus(ALL);
    setPriority(ALL);
    setArea(ALL);
    setWeek(ALL);
    setDue(ALL);
  };

  return (
    <>
      <PageHeader
        title="Employee Experience Action Center"
        subtitle="Turn employee experience signals into manager actions."
      />

      <div className="mb-5 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-6">
        {Object.entries(counts).map(([k, v]) => (
          <div key={k} className="bg-card px-4 py-3">
            <p className="eyebrow">{k}</p>
            <p
              className={cn(
                "mt-1 text-2xl font-semibold tabular-nums",
                k === "Overdue" && v > 0
                  ? "text-destructive"
                  : k === "Blocked" && v > 0
                    ? "text-warning"
                    : k === "Completed"
                      ? "text-success"
                      : "text-foreground",
              )}
            >
              {v}
            </p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.k}
            onClick={() => setTab(t.k)}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors",
              tab === t.k
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}{" "}
            <span className="ml-1 text-xs tabular-nums text-muted-foreground">
              {actions.filter(t.fn).length}
            </span>
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search actions…"
            className="h-9 pl-8"
          />
        </div>
        <FilterSelect
          value={status}
          onChange={setStatus}
          placeholder="All statuses"
          options={["To Do", "In Progress", "Blocked", "Overdue", "Completed", "Dismissed"].map(
            (v) => ({ v, l: v }),
          )}
        />
        <FilterSelect
          value={priority}
          onChange={setPriority}
          placeholder="All priorities"
          options={["Critical", "High", "Medium", "Low"].map((v) => ({ v, l: v }))}
        />
        <FilterSelect
          value={area}
          onChange={(v) => {
            setArea(v);
            setPage(0);
          }}
          placeholder="All areas"
          options={areas.map((v) => ({ v, l: v }))}
        />
        <FilterSelect
          value={week}
          onChange={(v) => {
            setWeek(v);
            setPage(0);
          }}
          placeholder="All weeks"
          options={weeks.map((w) => ({ v: String(w), l: `Week ${w}` }))}
        />
        <FilterSelect
          value={due}
          onChange={setDue}
          placeholder="Any due date"
          options={[
            { v: "overdue", l: "Overdue" },
            { v: "upcoming", l: "Not overdue" },
          ]}
        />
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="h-9 w-full text-[13px] sm:w-auto sm:min-w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="updated">Sort: Recently updated</SelectItem>
            <SelectItem value="due">Sort: Due date</SelectItem>
            <SelectItem value="priority">Sort: Priority</SelectItem>
          </SelectContent>
        </Select>
        {anyFilter && (
          <Button size="sm" variant="ghost" onClick={clear}>
            <X className="h-4 w-4" /> Clear filters
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No actions match" body="Try another view or clear your filters." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                {[
                  "Action",
                  "Priority",
                  "Status",
                  "Exploration area",
                  "Source week",
                  "Due",
                  "Updated",
                  "",
                ].map((h) => (
                  <th key={h} className="eyebrow px-4 py-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((a) => (
                <tr
                  key={a.id}
                  tabIndex={0}
                  onClick={() => setSelectedId(a.id)}
                  onKeyDown={(e) => e.key === "Enter" && setSelectedId(a.id)}
                  className={cn(
                    "group cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-accent/40 focus:bg-accent/40 focus:outline-none",
                    selectedId === a.id && "bg-accent/50",
                  )}
                >
                  <td className="max-w-xs px-4 py-3 font-medium text-foreground">{a.title}</td>
                  <td className="px-4 py-3">
                    <PriorityBadge priority={a.priority} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={a.status} />
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{a.explorationArea}</td>
                  <td className="px-4 py-3 tabular-nums text-muted-foreground">
                    Week {a.sourceWeek}
                  </td>
                  <td
                    className={cn(
                      "px-4 py-3 tabular-nums",
                      isOverdue(a) ? "text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {fmtDate(a.due)}
                    {isOverdue(a) && " · overdue"}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-muted-foreground">
                    {fmtDateTime(a.updated)}
                  </td>
                  <td className="px-2 py-3">
                    <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <span>
              Showing {rows.length === 0 ? 0 : safePage * PAGE_SIZE + 1}-
              {Math.min(rows.length, safePage * PAGE_SIZE + PAGE_SIZE)} of {rows.length} actions
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={safePage <= 0}
                onClick={() => setPage(safePage - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={safePage >= pageCount - 1}
                onClick={() => setPage(safePage + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      <ActionDrawer action={selected} onClose={() => setSelectedId(null)} />
    </>
  );
}
