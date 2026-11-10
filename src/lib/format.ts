/** Dates in the reader's language, Stockholm time. */
export function formatDate(ms: number, locale: string): string {
  return new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Stockholm",
  }).format(ms)
}
