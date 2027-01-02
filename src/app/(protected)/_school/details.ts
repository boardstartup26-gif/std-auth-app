export const SCHOOL_LIMIT = 120;
export const REMINDER_DELAY = 3 * 24 * 60 * 60 * 1000;

export function schoolDetails(metadata: Record<string, unknown>, now = Date.now()) {
  const value = metadata.school_name;
  const name = typeof value === "string" ? value.trim().slice(0, SCHOOL_LIMIT) : "";
  const until = metadata.school_remind_at;
  return { name, snoozed: typeof until === "number" && until > now };
}
