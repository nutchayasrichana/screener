// Small helpers for checking data that comes from the internet (untrusted).
// Used by every exchange adapter.

type UnknownRecord = Record<string, unknown>;

/** True for a plain object like { a: 1 }, so its fields can be read safely. */
export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

/** Converts a string like "48697.0" to a number. Returns null if it isn't a valid number. */
export function toNumber(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
