import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie } from "@tanstack/react-start/server";
import type { ActionRecord } from "../../domain/eep/actions.ts";
import {
  listManagerActions,
  loadDashboard,
  mutateAction,
  programmeFor,
  saveActionBundle,
} from "../../domain/eep/service.ts";
import type { Scope } from "../../domain/eep/config.ts";
import { toActionItem, toPulseView } from "./present.ts";
import type { ActionItem, AppOptions, ProgrammeView, PulseView, SessionUser } from "./types.ts";
import {
  authenticate,
  createSession,
  destroySession,
  getRuntime,
  readSession,
} from "../../server/runtime.server.ts";

const COOKIE = "eep_session";

function sessionOrThrow(): SessionUser {
  const user = readSession(getCookie(COOKIE));
  if (!user) {
    const error = new Error("unauthenticated");
    (error as Error & { statusCode?: number }).statusCode = 401;
    throw error;
  }
  return user;
}

function scopeFrom(
  data: { department?: string; lob?: string; week?: number; manager?: string },
  user: SessionUser,
): Scope {
  const lob = !data.lob || data.lob === "All LOBs" ? "" : data.lob;
  return {
    department: data.department || user.department,
    lob,
    week: Number(data.week),
    area: "",
    manager_id: data.manager || user.manager,
  };
}

export const getSessionUser = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionUser | null> => {
    return readSession(getCookie(COOKIE));
  },
);

export const login = createServerFn({ method: "POST" })
  .validator((data: { email?: string; password?: string }) => ({
    email: String(data?.email ?? ""),
    password: String(data?.password ?? ""),
  }))
  .handler(
    async ({ data }): Promise<{ ok: true; user: SessionUser } | { ok: false; error: string }> => {
      const user = authenticate(data.email, data.password);
      if (!user) return { ok: false, error: "Email or password is incorrect." };
      const session = createSession(user);
      setCookie(COOKIE, session.token, {
        httpOnly: true,
        path: "/",
        sameSite: "lax",
        maxAge: 14 * 24 * 3600,
      });
      return { ok: true, user };
    },
  );

export const logout = createServerFn({ method: "POST" }).handler(async () => {
  destroySession(getCookie(COOKIE));
  setCookie(COOKIE, "", { httpOnly: true, path: "/", sameSite: "lax", maxAge: 0 });
  return { ok: true };
});

export const getOptions = createServerFn({ method: "GET" }).handler(
  async (): Promise<AppOptions & { latestSurveyWeek: number | null; user: SessionUser }> => {
    const user = sessionOrThrow();
    const { options } = getRuntime();
    return { ...options, user };
  },
);

export const getProgramme = createServerFn({ method: "POST" })
  .validator((data: { department?: string; lob?: string; manager?: string }) => data ?? {})
  .handler(async ({ data }): Promise<ProgrammeView> => {
    const user = sessionOrThrow();
    const { service } = getRuntime();
    const lob = !data.lob || data.lob === "All LOBs" ? "" : data.lob;
    return programmeFor(service, {
      department: data.department || user.department,
      lob,
      manager_id: data.manager || user.manager,
    });
  });

export const getDashboard = createServerFn({ method: "POST" })
  .validator(
    (data: { department?: string; lob?: string; week?: number; manager?: string }) => data ?? {},
  )
  .handler(
    async ({
      data,
    }): Promise<
      PulseView & {
        resolved: {
          department: string;
          lob: string;
          manager: string;
          week: number;
          explorationArea: string;
        };
      }
    > => {
      const user = sessionOrThrow();
      const { service } = getRuntime();
      if (!Number.isInteger(Number(data.week)) || Number(data.week) < 1 || Number(data.week) > 16) {
        return {
          state: "error",
          message: "Week must be between 1 and 16.",
          summary: null,
          aiAvailable: false,
          resolved: {
            department: user.department,
            lob: data.lob || "",
            manager: user.manager,
            week: Number(data.week) || 0,
            explorationArea: "",
          },
        };
      }
      const scope = scopeFrom(data, user);
      const payload = await loadDashboard(service, scope);
      const view = toPulseView(payload);
      return {
        ...view,
        resolved: {
          department: payload.scope.department,
          lob: payload.scope.lob || "All LOBs",
          manager: payload.scope.manager_id,
          week: payload.scope.week,
          explorationArea:
            payload.programme.current_area ||
            (payload.state === "no_data" ? "No survey scheduled" : ""),
        },
      };
    },
  );

export const getActions = createServerFn({ method: "GET" }).handler(
  async (): Promise<ActionItem[]> => {
    const user = sessionOrThrow();
    const { service } = getRuntime();
    return listManagerActions(service, user.manager, user.department).map((a: ActionRecord) =>
      toActionItem(a, user.manager),
    );
  },
);

export const saveAction = createServerFn({ method: "POST" })
  .validator(
    (data: {
      id?: string;
      status?: string;
      priority?: string;
      due?: string;
      notes?: string;
      op?: string;
    }) => data ?? {},
  )
  .handler(async ({ data }): Promise<ActionItem> => {
    const user = sessionOrThrow();
    const { service } = getRuntime();
    const id = String(data.id ?? "");
    const result = data.op
      ? mutateAction(service, {
          managerId: user.manager,
          actionId: id,
          op: data.op,
          value: data.status ?? data.priority ?? data.due,
          note: data.notes,
        })
      : saveActionBundle(service, {
          managerId: user.manager,
          actionId: id,
          status: data.status,
          priority: data.priority,
          due: data.due?.slice(0, 10),
          notes: data.notes,
        });
    if (!result.ok) {
      const error = new Error(result.errors.join(", "));
      throw error;
    }
    return toActionItem(result.action, user.manager);
  });
