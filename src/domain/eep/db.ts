import { DatabaseSync } from "node:sqlite";
import type { ActionRecord, HistoryRow } from "./actions.ts";
import type { SnapshotRecord } from "./historical.ts";

export interface StoredResult {
  result_id: string;
  state: string;
  payload_json: string;
  snapshot_json: string | null;
  ai_pending: boolean;
}

export class EepDb {
  readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_json TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS actions (
        action_id TEXT PRIMARY KEY,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS action_history (
        history_id TEXT PRIMARY KEY,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS results (
        result_id TEXT PRIMARY KEY,
        state TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        snapshot_json TEXT,
        ai_pending INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
    `);
  }

  close(): void {
    this.db.close();
  }

  getSession(token: string): { user_json: string; expires_at: string } | null {
    const row = this.db
      .prepare("SELECT user_json, expires_at FROM sessions WHERE token = ?")
      .get(token) as { user_json: string; expires_at: string } | undefined;
    if (!row) return null;
    if (row.expires_at < new Date().toISOString()) {
      this.db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
      return null;
    }
    return row;
  }

  putSession(token: string, userJson: string, expiresAt: string): void {
    this.db
      .prepare("INSERT OR REPLACE INTO sessions (token, user_json, expires_at) VALUES (?, ?, ?)")
      .run(token, userJson, expiresAt);
  }

  deleteSession(token: string): void {
    this.db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  }

  countActions(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS n FROM actions").get() as { n: number };
    return Number(row.n);
  }

  getMeta(key: string): string | null {
    this.db.exec("CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    const row = this.db.prepare("SELECT value FROM app_meta WHERE key = ?").get(key) as
      { value: string } | undefined;
    return row?.value ?? null;
  }

  setMeta(key: string, value: string): void {
    this.db.exec("CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    this.db.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)").run(key, value);
  }

  deleteAllActions(): void {
    this.db.exec("DELETE FROM actions; DELETE FROM action_history;");
  }

  upsertAction(action: ActionRecord): void {
    this.db
      .prepare("INSERT OR REPLACE INTO actions (action_id, payload) VALUES (?, ?)")
      .run(action.action_id, JSON.stringify(action));
  }

  getAction(actionId: string): ActionRecord | null {
    const row = this.db.prepare("SELECT payload FROM actions WHERE action_id = ?").get(actionId) as
      { payload: string } | undefined;
    return row ? (JSON.parse(row.payload) as ActionRecord) : null;
  }

  listActions(): ActionRecord[] {
    const rows = this.db.prepare("SELECT payload FROM actions").all() as { payload: string }[];
    return rows.map((r) => JSON.parse(r.payload) as ActionRecord);
  }

  insertHistory(rows: HistoryRow[]): void {
    const stmt = this.db.prepare(
      "INSERT OR REPLACE INTO action_history (history_id, payload) VALUES (?, ?)",
    );
    for (const row of rows) stmt.run(row.history_id, JSON.stringify(row));
  }

  getResult(resultId: string): StoredResult | null {
    const row = this.db
      .prepare(
        "SELECT result_id, state, payload_json, snapshot_json, ai_pending FROM results WHERE result_id = ?",
      )
      .get(resultId) as StoredResult | undefined;
    if (!row) return null;
    return { ...row, ai_pending: Boolean(row.ai_pending) };
  }

  saveResult(result: StoredResult): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO results (result_id, state, payload_json, snapshot_json, ai_pending, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        result.result_id,
        result.state,
        result.payload_json,
        result.snapshot_json,
        result.ai_pending ? 1 : 0,
        new Date().toISOString(),
      );
  }

  listSnapshots(): SnapshotRecord[] {
    const rows = this.db
      .prepare(
        "SELECT payload_json, snapshot_json, result_id FROM results WHERE snapshot_json IS NOT NULL AND state = 'ok'",
      )
      .all() as { snapshot_json: string; payload_json: string }[];
    return rows.map((row) => {
      const payload = JSON.parse(row.payload_json) as {
        scope?: { department?: string; lob?: string; week?: number; area?: string };
      };
      const scope = payload.scope ?? {};
      return {
        week_number: scope.week ?? null,
        exploration_area: scope.area ?? "",
        department: scope.department ?? "",
        lob: scope.lob ?? "",
        snapshot_json: row.snapshot_json,
      };
    });
  }
}
