import { readFileSync } from "node:fs"
import { describe, expect, it } from "vite-plus/test"
import { anchor, index, openSections } from "./opui-index.ts"

const log = `# OPUI friction log

## Open

### Theming

#### 🟠 brutalist ties \`--ui-radius-x-small\` to \`--ui-radius\`, so checkboxes turn round

- What happened.

### Components

#### ⚪ Callout renders as \`<article>\`

#### 🟠 A \`<form>\` around a Dialog's content and footer loses the dialog's layout

### Missing components (planned in [ui#441](https://github.com/felix-bohlin/ui/issues/441))

- **File upload**

## Worked well (for balance)

#### ⚪ Not an open entry

## Resolved
`

describe("The OPUI log index", () => {
  it("makes GitHub's anchor for a heading, with a leading hyphen for the emoji", () => {
    expect(
      anchor(
        "🟠 brutalist ties `--ui-radius-x-small` to `--ui-radius`, so checkboxes turn round",
      ),
    ).toBe(
      "-brutalist-ties---ui-radius-x-small-to---ui-radius-so-checkboxes-turn-round",
    )
    expect(anchor("⚪ Callout renders as `<article>`")).toBe(
      "-callout-renders-as-article",
    )
    expect(anchor("🟠 A `<form>` around a Dialog's content and footer")).toBe(
      "-a-form-around-a-dialogs-content-and-footer",
    )
    expect(
      anchor(
        "Missing components (planned in [ui#441](https://github.com/felix-bohlin/ui/issues/441))",
      ),
    ).toBe("missing-components-planned-in-ui441")
  })

  it("reads only the entries under Open, by section", () => {
    expect(openSections(log).map(({ entries }) => entries.length)).toEqual([
      1, 2, 0,
    ])
  })

  it("lists every open entry with its severity, under a link to its section", () => {
    const body = index(log)
    expect(body).toContain("## Open (3)")
    expect(body).toContain(
      "### [Components](https://github.com/felix-bohlin/fredahead/blob/main/docs/opui-log.md#components)",
    )
    expect(body).toContain("- ⚪ Callout renders as `<article>`")
    expect(body).toContain(
      "### [Missing components (planned in ui#441)](https://github.com/felix-bohlin/fredahead/blob/main/docs/opui-log.md#missing-components-planned-in-ui441)",
    )
    expect(body).toContain("- In the log.")
    expect(body).not.toContain("Not an open entry")
  })

  it("fits the real log in an issue body, with every link short enough to survive the GitHub tool", () => {
    const body = index(
      readFileSync(new URL("../docs/opui-log.md", import.meta.url), "utf8"),
    )
    expect(body.length).toBeLessThan(65_536)
    expect(body).toMatch(/## Open \(\d+\)/)
    for (const [, url] of body.matchAll(/\]\((https[^)]*)\)/g))
      expect(url.length).toBeLessThan(150)
  })
})
