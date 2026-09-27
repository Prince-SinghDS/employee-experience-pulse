import { createFileRoute } from "@tanstack/react-router";
import { MessageSquareText } from "lucide-react";
import { PulseGate } from "@/components/eep/PulseGate";
import {
  AiUnavailableNotice,
  MetricCard,
  PageHeader,
  Panel,
  SectionHeader,
  SentimentBar,
  SignalRow,
  PrivacyState,
  toneText,
} from "@/components/eep/primitives";
import { cn } from "@/lib/utils";
import type { PulseSummary, QuestionSignal } from "@/lib/eep/types";

export const Route = createFileRoute("/_eep/insights")({
  head: () => ({
    meta: [
      { title: "Insights — Employee Experience Pulse" },
      {
        name: "description",
        content:
          "Explore question-level signals, themes and patterns behind the current experience.",
      },
      { property: "og:title", content: "Insights — Employee Experience Pulse" },
      {
        property: "og:description",
        content: "Explore the signals behind the current employee experience.",
      },
    ],
  }),
  component: Insights,
});

function Insights() {
  return (
    <>
      <PageHeader
        title="Employee Experience Insights"
        subtitle="Explore the signals behind the current experience."
      />
      <PulseGate>{(p) => <Body p={p} />}</PulseGate>
    </>
  );
}

function QuestionRow({ q }: { q: QuestionSignal }) {
  const pct = q.score != null && q.scaleMax ? (q.score / q.scaleMax) * 100 : 0;
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 border-b border-border/60 py-3.5 last:border-0 md:grid-cols-[1fr_80px_200px]">
      <div className="min-w-0">
        <p className="text-sm text-foreground">{q.question}</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground md:hidden">
          {q.responses} responses
        </p>
      </div>
      <p className="hidden text-right text-xs tabular-nums text-muted-foreground md:block">
        {q.responses} resp.
      </p>
      {q.score != null ? (
        <div className="flex items-center gap-3">
          <div className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-muted sm:block">
            <div className="h-full rounded-full bg-info" style={{ width: `${pct}%` }} />
          </div>
          <span className="w-14 text-right text-sm font-semibold tabular-nums text-foreground">
            {q.score}
            <span className="text-xs font-normal text-muted-foreground">/{q.scaleMax}</span>
          </span>
        </div>
      ) : (
        <span className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
          <MessageSquareText className="h-3.5 w-3.5" /> Open text · No numerical score
        </span>
      )}
    </li>
  );
}

function Body({ p }: { p: PulseSummary }) {
  return (
    <div className="space-y-5">
      {!p.aiAvailable && <AiUnavailableNotice />}
      <Panel>
        <SectionHeader eyebrow="Experience summary" title={p.context.explorationArea} />
        <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
          <MetricCard
            label="Score"
            value={p.experienceScore != null ? `${p.experienceScore} / ${p.scoreScale}` : "—"}
          />
          <MetricCard label="Responses" value={p.responses ?? "—"} />
          <MetricCard
            label="Response rate"
            value={p.responseRate != null ? `${p.responseRate}%` : "—"}
          />
          <MetricCard label="Confidence" value={p.confidence} />
        </div>
        <div className="mt-5 border-t border-border pt-5">
          <SentimentBar {...p.sentiment} />
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Panel>
          <SectionHeader eyebrow="Question-level signals" title="How each question landed" />
          <ul>
            {p.questions.map((q) => (
              <QuestionRow key={q.question} q={q} />
            ))}
          </ul>
        </Panel>
        <div className="space-y-5">
          <Panel>
            <SectionHeader eyebrow="Experience themes" title="Recurring threads" />
            <ul className="space-y-3">
              {p.themes.map((t) => (
                <li key={t.title} className="flex gap-3">
                  <span
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full bg-current",
                      toneText[t.tone ?? "neutral"],
                    )}
                  />
                  <div>
                    <p className="text-sm font-medium text-foreground">{t.title}</p>
                    <p className="text-[13px] text-muted-foreground">{t.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel>
            <SectionHeader eyebrow="Patterns" title="Perception & experience patterns" />
            <ul className="space-y-3">
              {p.patterns.map((x) => (
                <li key={x.label} className="rounded-md border border-border bg-background/40 p-3">
                  <p className="text-sm font-medium text-foreground">{x.label}</p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">{x.detail}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <SectionHeader eyebrow="Positive signals" title="What's working" />
          <ul>
            {p.working.map((w) => (
              <SignalRow key={w} tone="positive" title={w} />
            ))}
          </ul>
        </Panel>
        <Panel>
          <SectionHeader eyebrow="Friction" title="Needs attention" />
          <ul>
            {p.attention.map((a) => (
              <SignalRow key={a.text} tone={a.critical ? "critical" : "attention"} title={a.text} />
            ))}
          </ul>
        </Panel>
      </div>

      {p.privacyProtected ? (
        <PrivacyState />
      ) : (
        <Panel className="border-primary/30 bg-primary/5">
          <SectionHeader eyebrow="Recommended response" title="Interpretation for managers" />
          <p className="max-w-3xl text-[15px] leading-7 text-foreground/90">{p.interpretation}</p>
        </Panel>
      )}
    </div>
  );
}
