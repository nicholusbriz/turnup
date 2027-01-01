export function normalizeTrackParents(value: unknown): Map<string, string> {
  if (!value || typeof value !== "object") return new Map();

  const entries: Array<[unknown, unknown]> =
    value instanceof Map
      ? Array.from(value.entries())
      : Object.entries(value);
  const parents = new Map<string, string>();

  entries.forEach(([childId, parentId]) => {
    if (typeof childId !== "string" || parentId == null) return;
    parents.set(childId, String(parentId));
  });

  return parents;
}

export function serializeTrackParents(
  parents: ReadonlyMap<string, string>
): Record<string, string> {
  return Object.fromEntries(parents);
}
