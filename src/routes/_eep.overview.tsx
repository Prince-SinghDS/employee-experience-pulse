import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, GitCompareArrows, ShieldCheck } from "lucide-react";
import { PulseGate } from "@/components/eep/PulseGate";
import {
  AiUnavailableNotice,
  MetricCard,
  PageHeader,
  Panel,
  Pill,
  PriorityBadge,
  SectionHeader,
  SentimentBar,
  SignalRow,
  toneText,
} from "@/components/eep/primitives";
import { cn } from "@/lib/utils";
import type { PulseSummary } from "@/lib/eep/types";

export const Route = createFileRoute("/_eep/overview")({
  head: () => ({
    meta: [
      { title: "Overview — Employee Experience Pulse" },
      { name: "description", content: "A clear view of your team's current employee experience." },
      { property: "og:title", content: "Overview — Employee Experience Pulse" },
      {
        property: "og:description",
        content: "Scores, signals, themes and next steps from the latest pulse.",
      },
    ],
  }),
  component: Overview,
});

function Overview() {
  return (
    <>
      <PageHeader
        title="Employee Experience Overview"
        subtitle="A clear view of your team's current experience."
      />
      <PulseGate>{(p) => <OverviewBody p={p} />}</PulseGate>
    </>
  );
}

function Hero({ p }: { p: PulseSummary }) {
  return (
    <Panel className="relative overflow-hidden p-0">
      <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
        <div className="border-b border-border p-6 lg:border-b-0 lg:border-r">
          <p className="eyebrow">Experience score</p>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-5xl font-semibold tracking-tight tabular-nums text-foreground">
              {p.experienceScore ?? "—"}
            </span>
            <span className="text-lg text-muted-foreground">/ {p.scoreScale}</span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Week {p.programmeWeek} ·{" "}
            <span className="text-foreground">{p.context.explorationArea}</span>
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Pill
              tone={
                p.status === "Critical"
                  ? "critical"
                  : p.status === "Healthy"
                    ? "positive"
                    : p.status === "Unknown"
                      ? "neutral"
                      : "attention"
              }
            >
              {p.status}
            </Pill>
            <Pill tone="neutral">{p.confidence} confidence</Pill>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 p-6 sm:grid-cols-3">
          <MetricCard label="Responses" value={p.responses ?? "—"} />
          <MetricCard
            label="Response rate"
            value={p.responseRate != null ? `${p.responseRate}%` : "—"}
          />
          <MetricCard label="Programme week" value={`${p.programmeWeek} / ${p.programmeLength}`} />
          <div className="col-span-2 sm:col-span-3">
            <p className="eyebrow">Historical comparison</p>
            {p.comparison.available ? (
              <p className="mt-1.5 flex items-center gap-2 text-sm text-foreground">
                <GitCompareArrows className="h-4 w-4 text-info" /> {p.comparison.note}
              </p>
            ) : (
              <p className="mt-1.5 flex items-center gap-2 text-sm text-muted-foreground">
                <GitCompareArrows className="h-4 w-4" /> No comparable baseline available yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </Panel>
  );
}

function OverviewBody({ p }: { p: PulseSummary }) {
  const readout = [
    { k: "Overall read", v: p.readout.overall, tone: "neutral" as const },
    { k: "Main concern", v: p.readout.concern, tone: "attention" as const },
    { k: "Positive signal", v: p.readout.positive, tone: "positive" as const },
    ...(p.comparison.available && p.readout.changed
      ? [{ k: "What changed", v: p.readout.changed, tone: "neutral" as const }]
      : []),
  ];
  const progress = (p.programmeWeek / p.programmeLength) * 100;
  return (
    <div className="space-y-5">
      <Hero p={p} />
      {!p.aiAvailable && <AiUnavailableNotice />}

      <Panel>
        <SectionHeader eyebrow="Executive readout" title="The pulse at a glance" />
        <div
          className={cn(
            "grid gap-px overflow-hidden rounded-md border border-border bg-border",
            readout.length > 3 ? "md:grid-cols-4" : "md:grid-cols-3",
          )}
        >
          {readout.map((r) => (
            <div key={r.k} className="bg-card p-4">
              <p
                className={cn(
                  "text-[11px] font-semibold uppercase tracking-wider",
                  toneText[r.tone],
                )}
              >
                {r.k}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-foreground">{r.v}</p>
            </div>
          ))}
        </div>
      </Panel>

      {(p.keySignals.length > 0 || p.whatWeHeard || p.privacyProtected) && (
        <div className="grid gap-5 lg:grid-cols-2">
          {p.keySignals.length > 0 && (
            <Panel>
              <SectionHeader eyebrow="Key signals" title="What matters most now" />
              <ul>
                {p.keySignals.map((s) => (
                  <SignalRow key={s.title} {...s} />
                ))}
              </ul>
            </Panel>
          )}
          {(p.whatWeHeard || p.privacyProtected) && (
            <Panel>
              <SectionHeader eyebrow="Employee experience" title="What we heard" />
              {p.privacyProtected ? (
                <p className="flex items-start gap-2 text-sm text-muted-foreground">
                  <ShieldCheck className="h-4 w-4 text-info" /> Results protected for anonymity.
                </p>
              ) : (
                <p className="border-l-2 border-primary/60 pl-4 text-[15px] leading-7 text-foreground/90">
                  {p.whatWeHeard}
                </p>
              )}
            </Panel>
          )}
        </div>
      )}

      {p.themes.length > 0 && (
        <Panel>
          <SectionHeader eyebrow="Themes" title="Key themes in employee feedback" />
          <div className="grid gap-3 md:grid-cols-3">
            {p.themes.map((t) => (
              <div key={t.title} className="rounded-md border border-border bg-background/40 p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{t.title}</p>
                  {t.tone && (
                    <span
                      className={cn(
                        "mt-1 h-2 w-2 shrink-0 rounded-full bg-current",
                        toneText[t.tone],
                      )}
                    />
                  )}
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                  {t.description}
                </p>
                {t.mentions != null && (
                  <p className="mt-3 text-[11px] text-muted-foreground">{t.mentions} mentions</p>
                )}
              </div>
            ))}
          </div>
        </Panel>
      )}

      {(p.working.length > 0 || p.attention.length > 0) && (
        <div className="grid gap-5 lg:grid-cols-2">
          {p.working.length > 0 && (
            <Panel>
              <SectionHeader eyebrow="What's working" title="Strengths to protect" />
              <ul>
                {p.working.map((w) => (
                  <SignalRow key={w} tone="positive" title={w} />
                ))}
              </ul>
            </Panel>
          )}
          {p.attention.length > 0 && (
            <Panel>
              <SectionHeader eyebrow="Needs attention" title="Signals requiring manager focus" />
              <ul>
                {p.attention.map((a) => (
                  <SignalRow
                    key={a.text}
                    tone={a.critical ? "critical" : "attention"}
                    title={a.text}
                    description={a.description}
                  />
                ))}
              </ul>
            </Panel>
          )}
        </div>
      )}

      {p.sentiment.positive + p.sentiment.neutral + p.sentiment.negative > 0 && (
        <Panel>
          <SectionHeader
            eyebrow="Sentiment distribution"
            title="How the experience is being described"
          />
          <SentimentBar {...p.sentiment} />
        </Panel>
      )}

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <Panel>
          <SectionHeader
            eyebrow="Recommended next steps"
            title="Turn insight into action"
            action={
              <Link to="/actions" className="text-xs font-medium text-info hover:underline">
                View all actions
              </Link>
            }
          />
          <ul className="space-y-2">
            {p.recommendations.map((r) => (
              <li
                key={r.id}
                className="group flex flex-col gap-3 rounded-md border border-border bg-background/40 p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <PriorityBadge priority={r.priority} />
                    <span className="text-[11px] text-muted-foreground">
                      Week {r.sourceWeek} · {r.explorationArea}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-foreground">{r.title}</p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">{r.evidence}</p>
                </div>
                <Link
                  to="/actions"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Review action{" "}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <SectionHeader eyebrow="Programme" title="Progress in context" />
          <p className="text-3xl font-semibold tabular-nums text-foreground">
            Week {p.programmeWeek}{" "}
            <span className="text-base font-normal text-muted-foreground">
              / {p.programmeLength}
            </span>
          </p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            16-week programme · pulses every two weeks
          </p>
          <Link
            to="/journey"
            className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-info hover:underline"
          >
            View journey <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Panel>
      </div>
    </div>
  );
}
