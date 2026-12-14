export const VALID_COMMUNITY_CATEGORIES = new Set([
  "general",
  "web",
  "backend",
  "languages",
  "ai",
  "cloud",
  "systems",
  "career",
]);

export function normalizeTag(raw = ""): string {
  return String(raw)
    .trim()
    .toLowerCase()
    .replace(/^#+/, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "")
    .slice(0, 24);
}

export function normalizeTags(input: unknown, maxTags = 6): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  for (const item of input) {
    if (typeof item !== "string") continue;
    const clean = normalizeTag(item);
    if (clean.length >= 2 && !seen.has(clean)) {
      seen.add(clean);
      if (seen.size >= maxTags) break;
    }
  }
  return Array.from(seen);
}

export function sanitizeCategory(cat?: string): string {
  const clean = String(cat || "general")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return clean.length >= 2 ? clean : "general";
}
