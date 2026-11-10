import { describe, expect, it } from "vite-plus/test"
import { restoreOrder, splitStatements } from "./sql-dump.ts"

const dump = `PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE \`activities\` (\`id\` integer PRIMARY KEY, \`subject_id\` integer REFERENCES \`subjects\`(\`id\`));
INSERT INTO "activities" ("id","subject_id") VALUES(1,10);
CREATE TABLE \`subjects\` (\`id\` integer PRIMARY KEY);
INSERT INTO "subjects" ("id") VALUES(10);
INSERT INTO "posts" ("id","body") VALUES(10,'Hej; det är ''fest''
på lördag');
CREATE INDEX \`a\` ON \`activities\` (\`subject_id\`);
CREATE TRIGGER t AFTER INSERT ON subjects BEGIN
  UPDATE x SET n = n + 1;
  DELETE FROM y WHERE id = NEW.id;
END;`

describe("SQL dumps", () => {
  it("split at semicolons outside strings, and keep trigger bodies whole", () => {
    const statements = splitStatements(dump)
    expect(statements).toHaveLength(8)
    expect(statements[5]).toBe(
      `INSERT INTO "posts" ("id","body") VALUES(10,'Hej; det är ''fest''\npå lördag');`,
    )
    expect(statements[7]).toMatch(/^CREATE TRIGGER t[\s\S]*END;$/)
  })

  it("restore in an order an empty database accepts", () => {
    const kinds = restoreOrder(dump)
      .split("\n")
      .filter((line) => /^(PRAGMA|CREATE|INSERT)/.test(line))
      .map((line) => line.split(/[\s(]/).slice(0, 2).join(" "))
    expect(kinds).toEqual([
      "PRAGMA defer_foreign_keys=TRUE;",
      "CREATE TABLE",
      "CREATE TABLE",
      "INSERT INTO",
      "INSERT INTO",
      "INSERT INTO",
      "CREATE INDEX",
      "CREATE TRIGGER",
    ])
  })
})
