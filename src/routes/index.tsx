import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Loader2, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { EepMark } from "@/components/eep/primitives";
import { getSessionUser, login } from "@/lib/eep/api";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const user = await getSessionUser();
    if (user) throw redirect({ to: "/overview" });
  },
  head: () => ({
    meta: [
      { title: "Sign in — Employee Experience Pulse" },
      {
        name: "description",
        content:
          "Sign in to Employee Experience Pulse: turn employee feedback into manager intelligence and action.",
      },
      { property: "og:title", content: "Sign in — Employee Experience Pulse" },
      {
        property: "og:description",
        content: "Turn employee feedback into manager intelligence and action.",
      },
    ],
  }),
  component: Login,
});

function Login() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await login({
        data: {
          email: String(form.get("email") ?? ""),
          password: String(form.get("password") ?? ""),
        },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      await navigate({ to: "/overview" });
    } catch {
      setError("Sign-in failed. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-sidebar p-12 lg:flex">
        <div className="flex items-center gap-3">
          <EepMark className="h-9 w-9" />
          <span className="text-sm font-semibold tracking-tight text-foreground">
            Employee Experience Pulse
          </span>
        </div>
        <div className="max-w-md">
          <p className="eyebrow text-info">Manager intelligence</p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight text-foreground">
            Feedback <span className="text-muted-foreground">→</span> Intelligence{" "}
            <span className="text-muted-foreground">→</span> Action
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Understand what your team is experiencing, see the signals that matter, and turn them
            into focused actions — across a 16-week programme.
          </p>
        </div>
        <svg viewBox="0 0 600 120" className="w-full opacity-60" aria-hidden>
          <path
            d="M0 70 H120 L150 40 L190 100 L230 55 L260 70 H380 L410 30 L450 95 L480 70 H600"
            fill="none"
            className="stroke-primary/60"
            strokeWidth="1.5"
          />
          <path d="M0 80 H600" className="stroke-border" strokeDasharray="2 6" />
        </svg>
      </div>

      <div className="flex items-center justify-center px-6 py-12">
        <form onSubmit={submit} className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <EepMark className="h-9 w-9" />
            <span className="text-sm font-semibold text-foreground">Employee Experience Pulse</span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">Sign in</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Employee experience intelligence for managers.
          </p>

          <div className="mt-8 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Work email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="name@company.com"
                defaultValue="amy.fowler@company.com"
                autoComplete="email"
                required
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <a href="#" className="text-xs text-info hover:underline">
                  Forgot password?
                </a>
              </div>
              <Input
                id="password"
                name="password"
                type="password"
                defaultValue="demo-password"
                autoComplete="current-password"
                required
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox defaultChecked /> Remember me
            </label>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Sign in
            </Button>
            <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => toast.error("Enterprise SSO is not configured for this environment.")}
            >
              <KeyRound className="h-4 w-4" /> Continue with SSO
            </Button>
          </div>
          <p className="mt-8 text-center text-xs text-muted-foreground">
            Responses are anonymous. Individual comments are never attributed.
          </p>
        </form>
      </div>
    </div>
  );
}
