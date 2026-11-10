/** Dates in the reader's language, Stockholm time. */
export function formatDate(ms: number, locale: string): string {
  return new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Stockholm",
  }).format(ms)
}

/** A calendar day ("2027-05-14") as "14 maj 2027" / "14 May 2027". */
export function formatDay(date: string, locale: string): string {
  const [year, month, day] = date.split("-").map(Number)
  return new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(year, month - 1, day))
}
