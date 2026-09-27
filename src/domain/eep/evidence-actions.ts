/**
 * Manager actions taken directly from employee open responses.
 * One action per distinct requested change, tied to that survey week and area.
 */

import { actionSignature, calculateDueDate, similarText, type ActionRecord } from "./actions.ts";
import { DEFAULT_CONFIG, type EepConfig } from "./config.ts";
import { surveyTabsFromSheets, type SheetInput } from "./weeks.ts";

function text(value: unknown): string {
  return String(value ?? "").trim();
}

function priorityFor(closed: string): "high" | "medium" | "low" {
  const value = closed.toLowerCase();
  if (/very difficult|strongly disagree|struggling|fear of|highly unfair|rarely/.test(value)) {
    return "high";
  }
  if (/difficult|disagree|unclear|cautious|neutral|sometimes/.test(value)) return "medium";
  return "low";
}

function rank(priority: string): number {
  if (priority === "high") return 3;
  if (priority === "medium") return 2;
  return 1;
}

export function buildSurveyActions(input: {
  sheets: SheetInput[];
  department: string;
  managerId: string;
  lob?: string;
  config?: EepConfig | undefined;
  now?: Date | undefined;
}): ActionRecord[] {
  const now = input.now ?? new Date();
  const config = input.config ?? DEFAULT_CONFIG;
  const tabs = surveyTabsFromSheets(input.sheets);
  const actions: ActionRecord[] = [];

  for (const tab of tabs) {
    const sheet = input.sheets.find((item) => item.title === tab.title);
    const groups: {
      solution: string;
      concerns: string[];
      priority: "high" | "medium" | "low";
    }[] = [];

    for (const row of sheet?.rows ?? []) {
      const solution = text(row["Q4 (Open Solution)"]);
      const concern = text(row["Q2 (Open Context)"]);
      if (solution.length < 12) continue;
      const priority = priorityFor(text(row["Q1 (Closed Metric)"]));
      const existing = groups.find((group) => similarText(group.solution, solution));
      if (existing) {
        if (concern && !existing.concerns.includes(concern)) existing.concerns.push(concern);
        if (rank(priority) > rank(existing.priority)) existing.priority = priority;
      } else {
        groups.push({ solution, concerns: concern ? [concern] : [], priority });
      }
    }

    for (const group of groups) {
      const area = tab.area;
      const sourceSignal = group.solution;
      const signature = actionSignature(
        { department: input.department, lob: input.lob ?? "" },
        area,
        sourceSignal,
      );
      const evidence = [
        ...group.concerns.map((concern) => `Employee feedback: ${concern}`),
        `Requested change: ${group.solution}`,
      ];
      const created = now.toISOString();
      actions.push({
        action_id: `act_${signature}|w${tab.week}`,
        source_week: tab.week,
        exploration_area: area,
        source_signal: sourceSignal,
        evidence: evidence.join("\n"),
        title: group.solution.replace(/\.$/, ""),
        description: `In ${area}, employees asked for this change: ${group.solution}`,
        priority: group.priority,
        original_priority: group.priority,
        due_date: calculateDueDate(
          {
            department: input.department,
            lob: input.lob ?? "",
            week: tab.week,
            area,
            manager_id: input.managerId,
            pulse_date: created.slice(0, 10),
          },
          config,
          now,
        ),
        status: "To Do",
        department: input.department,
        lob: input.lob ?? "",
        manager_id: input.managerId,
        action_signature: signature,
        manager_notes: "",
        created_at: created,
        updated_at: created,
        completed_at: "",
      });
    }
  }

  return actions;
}
