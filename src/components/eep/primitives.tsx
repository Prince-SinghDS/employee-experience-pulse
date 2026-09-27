import type { ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Loader2,
  ShieldCheck,
  Sparkles,
  Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActionStatus, Priority, SignalTone } from "@/lib/eep/types";

export function EepMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} aria-hidden>
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="7"
        className="fill-primary/12 stroke-primary/45"
        strokeWidth="1"
      />
      <path
        d="M4.5 20.8 H9.2 a4.1 4.1 0 0 1 8.2 0 H19.8 l1.9 -4.2 l2.5 7.6 l2.1 -4.6 l1.7 1.2"
        fill="none"
        className="stroke-info"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="13.3" cy="12.5" r="2.8" className="fill-primary" />
    </svg>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-lg border border-border bg-card p-5", className)}>
      {children}
    </section>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-1 text-[15px] font-semibold text-foreground">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      {right}
    </div>
  );
}

const toneCls: Record<SignalTone, string> = {
  positive: "text-success bg-success/10 border-success/25",
  attention: "text-warning bg-warning/10 border-warning/25",
  critical: "text-destructive bg-destructive/10 border-destructive/25",
  neutral: "text-info bg-info/10 border-info/25",
};
export const toneText: Record<SignalTone, string> = {
  positive: "text-success",
  attention: "text-warning",
  critical: "text-destructive",
  neutral: "text-info",
};

export function Pill({
  tone,
  children,
  className,
}: {
  tone: SignalTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-medium",
        toneCls[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const tone: SignalTone =
    priority === "Critical"
      ? "critical"
      : priority === "High"
        ? "attention"
        : priority === "Medium"
          ? "neutral"
          : "neutral";
  return (
    <Pill
      tone={tone}
      className={priority === "Low" ? "border-border bg-muted text-muted-foreground" : ""}
    >
      {priority}
    </Pill>
  );
}

export function StatusBadge({ status }: { status: ActionStatus }) {
  const map: Record<ActionStatus, string> = {
    "To Do": "bg-muted text-muted-foreground border-border",
    "In Progress": "bg-primary/15 text-primary border-primary/30",
    Blocked: "bg-destructive/10 text-destructive border-destructive/25",
    Completed: "bg-success/10 text-success border-success/25",
    Dismissed: "bg-muted text-muted-foreground/70 border-border line-through",
    Overdue: "bg-destructive/10 text-destructive border-destructive/30",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-medium",
        map[status],
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="eyebrow">{label}</p>
      <div className="mt-1.5 text-xl font-semibold tabular-nums text-foreground">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function SentimentBar({
  positive,
  neutral,
  negative,
}: {
  positive: number;
  neutral: number;
  negative: number;
}) {
  const items = [
    { label: "Positive", v: positive, cls: "bg-success" },
    { label: "Neutral", v: neutral, cls: "bg-warning" },
    { label: "Negative", v: negative, cls: "bg-destructive" },
  ];
  return (
    <div>
      <div
        className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`Positive ${positive}%, neutral ${neutral}%, negative ${negative}%`}
      >
        {items.map((i) => (
          <div
            key={i.label}
            className={cn("h-full transition-all", i.cls)}
            style={{ width: `${i.v}%` }}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-5 text-xs">
        {items.map((i) => (
          <span key={i.label} className="flex items-center gap-2 text-muted-foreground">
            <span className={cn("h-2 w-2 rounded-full", i.cls)} />
            {i.label}
            <span className="font-semibold tabular-nums text-foreground">{i.v}%</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function StateShell({
  icon,
  title,
  body,
  tone = "neutral",
  children,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  tone?: SignalTone;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/50 px-6 py-12 text-center">
      <div
        className={cn("mb-3 grid h-10 w-10 place-items-center rounded-lg border", toneCls[tone])}
      >
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{body}</p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export const EmptyState = ({
  title = "No data for this selection",
  body = "There is no pulse data for the selected context. This is not the same as a zero result.",
  children,
}: {
  title?: string;
  body?: string;
  children?: ReactNode;
}) => (
  <StateShell icon={<Inbox className="h-5 w-5" />} title={title} body={body}>
    {children}
  </StateShell>
);

export const PrivacyState = ({
  body = "Too few responses were received to show qualitative feedback without risking anyone's anonymity. Insufficient data does not indicate a negative experience.",
}: {
  body?: string;
}) => (
  <StateShell
    icon={<ShieldCheck className="h-5 w-5" />}
    title="Results protected for anonymity"
    body={body}
    tone="neutral"
  />
);

export const NoBaselineState = () => (
  <StateShell
    icon={<Activity className="h-5 w-5" />}
    title="No comparable baseline available yet"
    body="A trend is only shown when an earlier pulse covered the same exploration area and a comparable scope. Different exploration areas are not compared."
  />
);

export function AiUnavailableNotice() {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-info/25 bg-info/5 px-4 py-3 text-sm">
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-info" />
      <div>
        <p className="font-medium text-foreground">
          Narrative insights are temporarily unavailable
        </p>
        <p className="text-muted-foreground">
          Scores, responses and sentiment are still shown. Written summaries will appear once the
          service recovers.
        </p>
      </div>
    </div>
  );
}

export function LoadingState({ label = "Loading pulse…" }: { label?: string }) {
  return (
    <div className="space-y-4" aria-busy>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> {label}
      </div>
      <div className="h-36 animate-pulse rounded-lg bg-card" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-48 animate-pulse rounded-lg bg-card" />
        <div className="h-48 animate-pulse rounded-lg bg-card" />
      </div>
    </div>
  );
}

export function SignalRow({
  tone,
  title,
  description,
}: {
  tone: SignalTone;
  title: string;
  description?: string | undefined;
}) {
  const Icon = tone === "positive" ? CheckCircle2 : AlertTriangle;
  return (
    <li className="flex gap-3 border-b border-border/60 py-3 first:pt-0 last:border-0 last:pb-0">
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", toneText[tone])} />
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{title}</p>
        {description && (
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
    </li>
  );
}

export const fmtDate = (iso: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
export const fmtDateTime = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};
