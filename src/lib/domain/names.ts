/**
 * Possessive forms for names in running text ("Lars vägg", "Annas vägg",
 * "James' wall", "Anna's wall"), so messages don't hard-code an "s".
 */
export function possessive(name: string, locale: "sv" | "en"): string {
  const trimmed = name.trim()
  if (locale === "sv") return /[sxz]$/i.test(trimmed) ? trimmed : `${trimmed}s`
  return /s$/i.test(trimmed) ? `${trimmed}'` : `${trimmed}'s`
}
