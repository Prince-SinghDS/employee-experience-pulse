import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  unavailableAi,
  validateActions,
  validateLongitudinal,
  validateSynthesis,
} from "../domain/eep/ai.ts";
import { DEFAULT_CONFIG } from "../domain/eep/config.ts";
import { EepDb } from "../domain/eep/db.ts";
import type { DeterministicPulse } from "../domain/eep/pipeline.ts";
import {
  buildOptions,
  ensureActionCatalog,
  loadSeed,
  type AiRunner,
  type EepService,
} from "../domain/eep/service.ts";

export interface SessionUser {
  email: string;
  manager: string;
  department: string;
}

const USERS: { email: string; password: string; manager: string; department: string }[] = [
  {
    email: "amy.fowler@company.com",
    password: "demo-password",
    manager: "Dr. Amy Farrah Fowler",
    department: "Cross-Functional Tech & Operations",
  },
];

let singleton: { service: EepService; options: ReturnType<typeof buildOptions> } | null = null;

function loadDotEnv(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function rootDir(): string {
  return process.env["EEP_ROOT"] || process.cwd();
}

loadDotEnv(path.join(rootDir(), ".env"));

export function getRuntime() {
  if (singleton) return singleton;
  const root = rootDir();
  const seed = loadSeed(path.join(root, "data", "seed"));
  const dbPath = process.env["EEP_DB_PATH"] || path.join(root, "data", "eep.sqlite");
  const db = new EepDb(dbPath);
  ensureActionCatalog(db, seed.sheets, seed.configRows);
  const service: EepService = {
    sheets: seed.sheets,
    config: DEFAULT_CONFIG,
    db,
    runAi: runAi,
  };
  singleton = { service, options: buildOptions(seed.configRows, seed.sheets) };
  return singleton;
}

export function resetRuntimeForTests(
  dbPath: string,
  seedDir: string,
): { service: EepService; options: ReturnType<typeof buildOptions> } {
  const seed = loadSeed(seedDir);
  const db = new EepDb(dbPath);
  ensureActionCatalog(db, seed.sheets, seed.configRows);
  const service: EepService = { sheets: seed.sheets, config: DEFAULT_CONFIG, db, runAi };
  return { service, options: buildOptions(seed.configRows, seed.sheets) };
}

function prompt(name: string): string {
  return readFileSync(path.join(rootDir(), "src", "domain", "eep", "prompts", name), "utf8");
}

function aiContext(pulse: DeterministicPulse) {
  return {
    analysis_scope: {
      department: pulse.scope.department,
      lob: pulse.scope.lob,
      week: pulse.scope.week,
      exploration_area: pulse.area,
    },
    data_availability: {
      has_week_data: pulse.has_week_data,
      privacy_threshold: pulse.privacy?.threshold ?? null,
      sample_size: pulse.privacy?.sample_size ?? 0,
      meets_anonymity_threshold: pulse.privacy?.meets_threshold === true,
      qualitative_responses_available:
        pulse.privacy?.meets_threshold === true && pulse.safe_comments.length > 0,
    },
    metrics: pulse.metrics,
    deterministic_signals: {
      status: pulse.status,
      confidence: pulse.confidence,
      rules: pulse.rules,
      patterns: pulse.patterns,
    },
    historical_context: pulse.historical,
    qualitative_evidence: pulse.privacy?.meets_threshold
      ? pulse.safe_comments.map((c) => ({ question_id: c.question_id, text: c.text }))
      : [],
  };
}

async function gemini(system: string, user: string): Promise<string | null> {
  const key = process.env["GEMINI_API_KEY"] || process.env["GOOGLE_API_KEY"] || "";
  if (!key) return null;
  const model = process.env["GEMINI_MODEL"] || "gemini-3.1-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: `${system}\n\nSUPPLIED DATA\n${user}` }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 8000, topP: 1 },
    }),
  });
  if (!response.ok) {
    console.error("AI request failed", response.status);
    return null;
  }
  const body = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  return body.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("\n") ?? null;
}

const runAi: AiRunner = async (pulse) => {
  const key = process.env["GEMINI_API_KEY"] || process.env["GOOGLE_API_KEY"] || "";
  if (!key || !pulse.metrics || !pulse.historical) {
    const missing = unavailableAi(true);
    return {
      bundle: {
        qualitative: missing.qualitative,
        longitudinal: missing.longitudinal,
        actions: missing.actions,
        executive: missing.executive,
      },
      pendingCredentials: true,
    };
  }
  const comparable = pulse.historical.comparable === true;
  const evidence = aiContext(pulse);
  const ctx = JSON.stringify(evidence);
  try {
    const synthesis = validateSynthesis(await gemini(prompt("synthesis.txt"), ctx), {
      comparable,
      evidence,
    });
    const qualitative = {
      themes: synthesis["themes"],
      positive_signals: synthesis["whats_working"],
      negative_signals: [],
      friction_points: [],
      recurring_concerns: [],
      _invalid: synthesis["_invalid"] === true,
    };
    const longitudinal = comparable
      ? validateLongitudinal(
          await gemini(
            prompt("longitudinal.txt"),
            JSON.stringify({ historical: pulse.historical, synthesis, metrics: pulse.metrics }),
          ),
          true,
        )
      : {
          baseline_available: false,
          recurring_issues: [],
          recurring_themes: [],
          persistent_signals: [],
          valid_patterns: [],
          _invalid: false,
          _suppressed_without_baseline: true,
        };
    const actions =
      synthesis["_invalid"] === true
        ? { actions: [], _invalid: true }
        : validateActions(
            await gemini(
              prompt("action.txt"),
              JSON.stringify({
                metrics: pulse.metrics,
                rules: pulse.rules,
                patterns: pulse.patterns,
                synthesis,
                historical: pulse.historical,
                instruction:
                  "Return at most 3 actions. Do not create an action that only restates a theme. Each action needs a specific manager behavior supported by the supplied evidence.",
              }),
            ),
          );
    return {
      bundle: { qualitative, longitudinal, actions, executive: synthesis },
      pendingCredentials: false,
    };
  } catch (error) {
    console.error("AI pipeline failed", error instanceof Error ? error.message : "error");
    const failed = unavailableAi(false);
    return {
      bundle: {
        qualitative: failed.qualitative,
        longitudinal: failed.longitudinal,
        actions: failed.actions,
        executive: failed.executive,
      },
      pendingCredentials: false,
    };
  }
};

export function authenticate(email: string, password: string): SessionUser | null {
  const user = USERS.find(
    (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password,
  );
  if (!user) return null;
  return { email: user.email, manager: user.manager, department: user.department };
}

export function createSession(user: SessionUser): { token: string; expiresAt: string } {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();
  getRuntime().service.db.putSession(token, JSON.stringify(user), expiresAt);
  return { token, expiresAt };
}

export function readSession(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const row = getRuntime().service.db.getSession(token);
  if (!row) return null;
  return JSON.parse(row.user_json) as SessionUser;
}

export function destroySession(token: string | undefined): void {
  if (token) getRuntime().service.db.deleteSession(token);
}
