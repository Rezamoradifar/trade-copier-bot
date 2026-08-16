/** Escapes Telegram legacy-Markdown special characters in free-form text (product
    names/descriptions, usernames, etc.) before it's interpolated into a message sent
    with parse_mode: "Markdown" - otherwise a single stray `_`, `*`, `` ` `` or `[`
    breaks entity parsing and the whole send fails. */
export function escapeMarkdown(text: string): string {
  return text.replace(/([_*`[])/g, "\\$1");
}

export function formatUsd(value: number | string): string {
  return Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export function formatDate(date: Date | null): string {
  if (!date) return "—";
  return date.toISOString().slice(0, 10);
}

export function daysRemaining(expiresAt: Date | null): number {
  if (!expiresAt) return 0;
  return Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
}
