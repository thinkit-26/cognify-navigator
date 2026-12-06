// A student's class (9 to 12), stored as text on their profile. Older values like "Class 11, PCM"
// still read as 11.

export const CLASS_OPTIONS = ["9", "10", "11", "12"] as const;

export function classKey(value: string | null | undefined): string | null {
  return String(value ?? "").match(/\b(9|10|11|12)\b/)?.[1] ?? null;
}

export const classLabel = (value: string | null | undefined) => {
  const k = classKey(value);
  return k ? `Class ${k}` : "No class set";
};
