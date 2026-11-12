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
  const rows = new Map<string, string[]>()
  const after: string[] = []
  for (const statement of splitStatements(sql)) {
    if (/^PRAGMA/i.test(statement)) pragmas.push(statement)
    else if (/^CREATE\s+TABLE/i.test(statement)) tables.push(statement)
    else if (/^INSERT/i.test(statement)) {
      const table = insertTable(statement)
      rows.set(table, [...(rows.get(table) ?? []), statement])
    } else after.push(statement)
  }

  // Remote D1 checks foreign keys as rows arrive (the export's
  // defer_foreign_keys doesn't hold across an import), so parent tables'
  // rows go first, and a table's references to itself (users.invited_by,
  // users.best_friend_id: best friends point at each other) are inserted
  // as NULL and set once every row is in.
  const refs = new Map(tables.map((t) => [tableName(t), references(t)]))
  const inserts: string[] = []
  const fixups: string[] = []
  for (const table of parentsFirst([...rows.keys()], refs)) {
    const selfColumns = (refs.get(table) ?? [])
      .filter((r) => r.table === table)
      .map((r) => r.column)
    for (const statement of rows.get(table)!) {
      if (!selfColumns.length) {
        inserts.push(statement)
        continue
      }
      const { insert, updates } = deferSelfReferences(statement, selfColumns)
      inserts.push(insert)
      fixups.push(...updates)
    }
  }
  return (
    [...pragmas, ...tables, ...inserts, ...fixups, ...after].join("\n") + "\n"
  )
}

type Reference = { column: string; table: string }

const ident = String.raw`[\`"\[]?(\w+)[\`"\]]?`

function tableName(create: string) {
  return create.match(
    new RegExp(
      String.raw`^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?` + ident,
      "i",
    ),
  )![1]
}

function insertTable(insert: string) {
  return insert.match(
    new RegExp(String.raw`^INSERT\s+(?:OR\s+\w+\s+)?INTO\s+` + ident, "i"),
  )![1]
}

/** Foreign keys of a CREATE TABLE: column-level and table-level forms. */
export function references(create: string): Reference[] {
  const found: Reference[] = []
  const tableLevel = new RegExp(
    String.raw`FOREIGN\s+KEY\s*\(\s*` +
      ident +
      String.raw`\s*\)\s*REFERENCES\s+` +
      ident,
    "gi",
  )
  for (const m of create.matchAll(tableLevel))
    found.push({ column: m[1], table: m[2] })
  const body = create.replace(tableLevel, "")
  const columnLevel = new RegExp(
    String.raw`(?:\(|,)\s*` +
      ident +
      String.raw`\s+[^,(]*?REFERENCES\s+` +
      ident,
    "gi",
  )
  for (const m of body.matchAll(columnLevel))
    found.push({ column: m[1], table: m[2] })
  return found
}

/** Tables in an order where each comes after the tables it references (cycles keep dump order). */
function parentsFirst(names: string[], refs: Map<string, Reference[]>) {
  const done = new Set<string>()
  const order: string[] = []
  const visit = (name: string, path: Set<string>) => {
    if (done.has(name) || path.has(name)) return
    path.add(name)
    for (const r of refs.get(name) ?? [])
      if (r.table !== name && names.includes(r.table)) visit(r.table, path)
    path.delete(name)
    done.add(name)
    order.push(name)
  }
  for (const name of names) visit(name, new Set())
  return order
}

/** An INSERT with the given columns set to NULL, and UPDATEs that put them back. */
function deferSelfReferences(insert: string, columns: string[]) {
  const m = insert.match(
    /^(INSERT[^(]*)\(([^)]*)\)\s*VALUES\s*\(([\s\S]*)\);?$/i,
  )
  if (!m) return { insert, updates: [] }
  const names = m[2]
    .split(",")
    .map((c) => c.trim().replace(/^[`"[]|[`"\]]$/g, ""))
  const values = splitTopLevel(m[3])
  const id = names.indexOf("id")
  const updates: string[] = []
  for (const column of columns) {
    const i = names.indexOf(column)
    if (i === -1 || id === -1 || /^NULL$/i.test(values[i].trim())) continue
    updates.push(
      `UPDATE "${insertTable(insert)}" SET "${column}" = ${values[i].trim()} WHERE "id" = ${values[id].trim()};`,
    )
    values[i] = "NULL"
  }
  return { insert: `${m[1]}(${m[2]}) VALUES(${values.join(",")});`, updates }
}

/** Splits a VALUES list at commas outside quotes and parentheses. */
function splitTopLevel(list: string) {
  const parts: string[] = []
  let depth = 0
  let quote: string | null = null
  let start = 0
  for (let i = 0; i < list.length; i++) {
    const char = list[i]
    if (quote) {
      if (char === quote) {
        if (list[i + 1] === quote) i++
        else quote = null
      }
    } else if (char === "'" || char === '"') quote = char
    else if (char === "(") depth++
    else if (char === ")") depth--
    else if (char === "," && depth === 0) {
      parts.push(list.slice(start, i))
      start = i + 1
    }
  }
  parts.push(list.slice(start))
  return parts
}
