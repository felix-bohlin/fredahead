import { describe, expect, it } from "vite-plus/test"
import { crc32, zip } from "./zip.ts"

describe("zip", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926)
    expect(crc32(new Uint8Array())).toBe(0)
  })

  it("writes stored entries with a central directory", async () => {
    const data = new TextEncoder().encode("hej")
    const blob = zip([
      { name: "a.txt", data, modified: new Date(2027, 4, 14, 12, 30) },
      { name: "mapp/å.txt", data },
    ])
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const view = new DataView(bytes.buffer)
    expect(view.getUint32(0, true)).toBe(0x04034b50)
    // End of central directory: two entries, and it points at the directory.
    const end = bytes.length - 22
    expect(view.getUint32(end, true)).toBe(0x06054b50)
    expect(view.getUint16(end + 10, true)).toBe(2)
    const dir = view.getUint32(end + 16, true)
    expect(view.getUint32(dir, true)).toBe(0x02014b50)
    // The first entry's data follows its 30-byte header and name.
    expect(new TextDecoder().decode(bytes.slice(30 + 5, 30 + 5 + 3))).toBe(
      "hej",
    )
  })
})
