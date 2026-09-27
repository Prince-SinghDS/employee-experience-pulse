/** Sheet-tab selection ported from the n8n Select Week Tab node. */

export interface SurveyTab {
  title: string;
  week: number;
  area: string;
}

export interface SheetInput {
  title: string;
  rows: Record<string, string>[];
}

export function extractWeek(title: string): number | null {
  const match = String(title || "").match(/\b(?:week|wk)\s*0?(\d{1,2})\b/i);
  return match ? parseInt(match[1]!, 10) : null;
}

/**
 * Area label from a sheet title.
 * The workflow strips a leading "Week N -" prefix.
 * The supplied workbook uses "Area(Week N)", so leftover brackets are removed
 * after the same week-token strip. The area is still taken from the sheet title,
 * not invented from a separate list.
 */
/** Area written on the survey rows, which is the programme name for that week. */
export function areaFromResponses(rows: Record<string, string>[]): string {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const area = String(row["Area of Exploration"] || row["exploration_area"] || "").trim();
    if (!area) continue;
    counts.set(area, (counts.get(area) ?? 0) + 1);
  }
  let best = "";
  let count = 0;
  for (const [area, n] of counts) {
    if (n > count) {
      best = area;
      count = n;
    }
  }
  return best;
}

export function extractArea(title: string): string {
  let area = String(title || "").trim();
  area = area.replace(/\b(?:week|wk)\s*0?\d{1,2}\b/i, "");
  area = area
    .replace(/^[\s\-–—_:|()]+/, "")
    .replace(/[\s\-–—_:|()]+$/, "")
    .trim();
  area = area.replace(/\(\s*\)/g, "").trim();
  return area;
}

export function surveyTabsFromSheets(sheets: SheetInput[], eligibleTab = ""): SurveyTab[] {
  const eligibleLc = eligibleTab.trim().toLowerCase();
  const tabs = sheets
    .map((sheet, index) => ({ title: String(sheet.title || "").trim(), index }))
    .filter((tab) => tab.title && tab.title.toLowerCase() !== eligibleLc)
    .sort((a, b) => a.index - b.index);

  return tabs
    .map((tab) => {
      const week = extractWeek(tab.title);
      if (week == null) return null;
      const sheet = sheets[tab.index];
      const area = areaFromResponses(sheet?.rows ?? []) || extractArea(tab.title);
      return { title: tab.title, week, area };
    })
    .filter((tab): tab is SurveyTab => tab != null);
}

export interface WeekSelection {
  week: number;
  tab: SurveyTab | null;
  area: string;
  has_tab: "yes" | "no";
  selection_error: string;
  available_survey_weeks: number[];
  survey_tabs: SurveyTab[];
}

export function selectWeekTab(sheets: SheetInput[], week: number, eligibleTab = ""): WeekSelection {
  const survey_tabs = surveyTabsFromSheets(sheets, eligibleTab);
  const available_survey_weeks = [...new Set(survey_tabs.map((t) => t.week))].sort((a, b) => a - b);
  const matches = survey_tabs.filter((tab) => tab.week === week);

  let tab: SurveyTab | null = null;
  let selection_error = "";
  if (week < 1 || week > 16) selection_error = "invalid_week";
  else if (matches.length === 0) selection_error = "no_survey_for_week";
  else if (matches.length > 1) selection_error = "multiple_survey_tabs_for_week";
  else tab = matches[0] ?? null;

  const has_tab = tab && !selection_error ? "yes" : "no";
  return {
    week,
    tab,
    area: tab?.area ?? "",
    has_tab,
    selection_error,
    available_survey_weeks,
    survey_tabs,
  };
}

export function latestSurveyWeek(sheets: SheetInput[]): number | null {
  const weeks = surveyTabsFromSheets(sheets)
    .filter((tab) => {
      const sheet = sheets.find((s) => s.title === tab.title);
      return (sheet?.rows.length ?? 0) > 0;
    })
    .map((tab) => tab.week);
  if (!weeks.length) return null;
  return Math.max(...weeks);
}
