/** Turn structured values into display text. Never returns "[object Object]". */

const TEXT_KEYS = [
  "text",
  "title",
  "theme",
  "message",
  "label",
  "detail",
  "description",
  "evidence",
  "evidence_summary",
  "explanation",
  "pattern",
  "summary",
  "name",
  "question_text",
  "source_signal",
] as const;

export function asText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value.map(asText).filter(Boolean).join("; ");
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of TEXT_KEYS) {
      const found = record[key];
      if (typeof found === "string" && found.trim()) return found.trim();
    }
    return "";
  }
  return "";
}

export function asLines(value: unknown): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) {
    return value
      .map(asText)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const single = asText(value);
  return single ? [single] : [];
}

export function containsObjectObject(value: unknown): boolean {
  if (typeof value === "string") return value.includes("[object Object]");
  if (Array.isArray(value)) return value.some(containsObjectObject);
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some(containsObjectObject);
  }
  return false;
}
