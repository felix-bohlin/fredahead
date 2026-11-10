/**
 * Splits a SQL dump (`wrangler d1 export`) into statements and puts them in
 * an order that imports into an empty database: every table first, then
 * the rows, then indexes and triggers. The export itself interleaves them
 * (a table's rows right after it), so rows can arrive before a table they
 * reference exists ("no such table"). Triggers go last so restored rows
 * don't fire them: the counters they keep are restored as rows too.
 */

/** Statements, split at `;` outside quotes (and at a trigger's `END;`). */
export function splitStatements(sql: string): string[] {
  const statements: string[] = []
  let start = 0
  let quote: string | null = null
  for (let i = 0; i < sql.length; i++) {
    const char = sql[i]
    if (quote) {
      if (char === quote) {
        // A doubled quote is an escaped quote, not the end.
        if (sql[i + 1] === quote) i++
        else quote = null
      }
      continue
    }
    if (char === "'" || char === '"' || char === "`") {
      quote = char
      continue
    }
    if (char !== ";") continue
    const statement = sql.slice(start, i + 1).trim()
    // A trigger's body has its own `;`s; it ends with `END;`.
    if (/^CREATE\s+TRIGGER/i.test(statement) && !/\bEND\s*;$/i.test(statement))
      continue
    if (statement !== ";") statements.push(statement)
    start = i + 1
  }
  const rest = sql.slice(start).trim()
  if (rest) statements.push(rest)
  return statements
}

export function restoreOrder(sql: string): string {
  const pragmas: string[] = []
  const tables: string[] = []
  const rows: string[] = []
  const after: string[] = []
  for (const statement of splitStatements(sql)) {
    if (/^PRAGMA/i.test(statement)) pragmas.push(statement)
    else if (/^CREATE\s+TABLE/i.test(statement)) tables.push(statement)
    else if (/^INSERT/i.test(statement)) rows.push(statement)
    else after.push(statement)
  }
  return [...pragmas, ...tables, ...rows, ...after].join("\n") + "\n"
}
