import { describe, expect, it } from "vite-plus/test"
import { idsByName, parseD1List, pinDatabaseIds } from "./d1-ids.ts"

const config = `{
  "d1_databases": [
    { "binding": "DB", "database_name": "fredahead", "migrations_dir": "drizzle" },
  ],
  "previews": {
    "d1_databases": [
      {
        "binding": "DB",
        "database_name": "fredahead-preview",
        "migrations_dir": "drizzle",
      },
    ],
  },
  "env": { "dev": { "d1_databases": [{ "binding": "DB", "database_name": "fredahead", }] } },
}`

describe("pinDatabaseIds", () => {
  it("pins every binding with that name and leaves others alone", () => {
    const { text, pinned } = pinDatabaseIds(
      config,
      new Map([["fredahead", "prod-id"]]),
    )
    expect(pinned).toBe(2)
    expect(text.match(/"database_id": "prod-id"/g)).toHaveLength(2)
    expect(text).not.toContain('"fredahead-preview", "database_id"')
  })

  it("doesn't match a name that is a prefix of another", () => {
    const { text } = pinDatabaseIds(config, new Map([["fredahead", "prod-id"]]))
    expect(text).toContain('"database_name": "fredahead-preview",\n')
  })

  it("is idempotent", () => {
    const ids = new Map([["fredahead-preview", "preview-id"]])
    const once = pinDatabaseIds(config, ids)
    const twice = pinDatabaseIds(once.text, ids)
    expect(once.pinned).toBe(1)
    expect(twice.pinned).toBe(0)
    expect(twice.text).toBe(once.text)
  })
})

describe("idsByName", () => {
  it("maps found and missing names", () => {
    const list = [
      { uuid: "a", name: "fredahead-preview" },
      { uuid: "b", name: "other" },
    ]
    expect(idsByName(list, ["fredahead-preview", "fredahead"])).toEqual(
      new Map([
        ["fredahead-preview", "a"],
        ["fredahead", undefined],
      ]),
    )
  })
})

describe("parseD1List", () => {
  it("skips a banner before the JSON", () => {
    expect(
      parseD1List(' ⛅️ wrangler 4.160.0\n[{"uuid":"a","name":"x"}]'),
    ).toEqual([{ uuid: "a", name: "x" }])
  })

  it("throws without JSON", () => {
    expect(() => parseD1List("error")).toThrow()
  })
})
