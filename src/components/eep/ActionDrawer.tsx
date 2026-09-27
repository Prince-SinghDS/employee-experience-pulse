import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, X, Ban } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PriorityBadge, StatusBadge, fmtDateTime } from "./primitives";
import { useEep } from "@/lib/eep/store";
import type { ActionItem, ActionStatus, Priority } from "@/lib/eep/types";

const STATUSES: ActionStatus[] = ["To Do", "In Progress", "Blocked", "Completed", "Dismissed"];
const PRIORITIES: Priority[] = ["Critical", "High", "Medium", "Low"];

export function ActionDrawer({
  action,
  onClose,
}: {
  action: ActionItem | null;
  onClose: () => void;
}) {
  const { saveAction } = useEep();
  const [form, setForm] = useState<ActionItem | null>(action);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => {
    setForm(action);
    setState("idle");
  }, [action?.id]);
  // Keep "updated" etc. in sync after save
  useEffect(() => {
    if (action && form && action.id === form.id && state === "saved")
      setForm((f) => (f ? { ...f, updated: action.updated } : f));
  }, [action?.updated]);

  if (!form || !action) return <Sheet open={false} />;
  const dirty =
    form.rawStatus !== action.rawStatus ||
    form.priority !== action.priority ||
    form.due.slice(0, 10) !== action.due.slice(0, 10) ||
    form.notes !== action.notes;

  const persist = async (patch: Partial<ActionItem>, msg: string) => {
    setState("saving");
    try {
      const saved = await saveAction(form.id, patch);
      setForm(saved);
      setState("saved");
      toast.success(msg);
    } catch {
      setState("error");
      toast.error("Couldn't save changes. Please try again.");
    }
  };

  return (
    <Sheet open={!!action} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-y-auto border-border bg-card p-0 sm:max-w-xl"
      >
        <div className="border-b border-border p-6 pr-12">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={action.status} />
            <PriorityBadge priority={action.priority} />
          </div>
          <SheetTitle className="mt-3 text-lg font-semibold leading-snug text-foreground">
            {form.title}
          </SheetTitle>
          <SheetDescription className="mt-1 text-xs text-muted-foreground">
            Last updated {fmtDateTime(action.updated)}
          </SheetDescription>
        </div>

        <div className="flex-1 space-y-6 p-6">
          <section>
            <p className="eyebrow">Why this matters</p>
            <p className="mt-2 text-sm leading-relaxed text-foreground">{form.whyItMatters}</p>
          </section>
          <dl className="grid grid-cols-3 gap-4 rounded-md border border-border bg-background/40 p-4 text-sm">
            <div>
              <dt className="eyebrow">Source</dt>
              <dd className="mt-1 text-foreground">{form.source}</dd>
            </div>
            <div>
              <dt className="eyebrow">Week</dt>
              <dd className="mt-1 text-foreground">Week {form.sourceWeek}</dd>
            </div>
            <div>
              <dt className="eyebrow">Area</dt>
              <dd className="mt-1 text-foreground">{form.explorationArea}</dd>
            </div>
          </dl>
          <section>
            <p className="eyebrow">Evidence</p>
            <ul className="mt-2 space-y-1.5 text-sm text-foreground/90">
              {form.evidence.map((e) => (
                <li key={e} className="border-l-2 border-info/50 pl-3">
                  {e}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <p className="eyebrow">Recommended approach</p>
            <ol className="mt-2 space-y-1.5 text-sm text-foreground/90">
              {form.approach.map((a, i) => (
                <li key={a} className="flex gap-3">
                  <span className="text-xs tabular-nums text-muted-foreground">{i + 1}.</span>
                  {a}
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-md border border-border p-4">
            <p className="eyebrow mb-3">Action management</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="text-xs text-muted-foreground">Status</span>
                <Select
                  value={form.rawStatus}
                  onValueChange={(v) => {
                    setForm({
                      ...form,
                      rawStatus: v as ActionItem["rawStatus"],
                      status: v as ActionStatus,
                    });
                    setState("idle");
                  }}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="space-y-1">
                <span className="text-xs text-muted-foreground">Priority</span>
                <Select
                  value={form.priority}
                  onValueChange={(v) => {
                    setForm({ ...form, priority: v as Priority });
                    setState("idle");
                  }}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="space-y-1">
                <span className="text-xs text-muted-foreground">Due date</span>
                <Input
                  type="date"
                  className="h-9"
                  value={form.due.slice(0, 10)}
                  onChange={(e) => {
                    if (e.target.value) {
                      setForm({ ...form, due: e.target.value });
                      setState("idle");
                    }
                  }}
                />
              </label>
            </div>
            <label className="mt-3 block space-y-1">
              <span className="text-xs text-muted-foreground">Manager notes</span>
              <Textarea
                rows={3}
                value={form.notes}
                placeholder="Add context, progress or blockers…"
                onChange={(e) => {
                  setForm({ ...form, notes: e.target.value });
                  setState("idle");
                }}
              />
            </label>
          </section>
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-border bg-card p-4">
          <Button
            size="sm"
            onClick={() =>
              persist(
                {
                  status: form.rawStatus,
                  rawStatus: form.rawStatus,
                  priority: form.priority,
                  due: form.due.slice(0, 10),
                  notes: form.notes,
                },
                "Changes saved",
              )
            }
            disabled={!dirty || state === "saving"}
          >
            {state === "saving" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : state === "saved" && !dirty ? (
              <Check className="h-4 w-4" />
            ) : null}
            {state === "saving"
              ? "Saving…"
              : state === "saved" && !dirty
                ? "Saved"
                : "Save changes"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-success"
            disabled={state === "saving" || action.rawStatus === "Completed"}
            onClick={() =>
              persist(
                {
                  status: "Completed",
                  rawStatus: "Completed",
                  priority: form.priority,
                  due: form.due.slice(0, 10),
                  notes: form.notes,
                },
                "Action marked completed",
              )
            }
          >
            <Check className="h-4 w-4" /> Mark completed
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground"
            disabled={state === "saving" || action.rawStatus === "Dismissed"}
            onClick={() =>
              persist(
                {
                  status: "Dismissed",
                  rawStatus: "Dismissed",
                  priority: form.priority,
                  due: form.due.slice(0, 10),
                  notes: form.notes,
                },
                "Action dismissed",
              )
            }
          >
            <Ban className="h-4 w-4" /> Dismiss
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={onClose}>
            <X className="h-4 w-4" /> Close
          </Button>
          {state === "error" && (
            <p className="w-full text-xs text-destructive">Save failed — your edits are kept.</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
