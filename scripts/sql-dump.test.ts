import { DatabaseSync } from "node:sqlite"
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

  it("imports where foreign keys are checked row by row (remote D1)", () => {
    // Children before parents, and best friends pointing at each other.
    const export_ = `PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE \`posts\` (\`id\` integer PRIMARY KEY, \`author_id\` integer, FOREIGN KEY (\`author_id\`) REFERENCES \`users\`(\`id\`));
INSERT INTO "posts" ("id","author_id") VALUES(7,2);
CREATE TABLE \`users\` (\`id\` integer PRIMARY KEY, \`name\` text, \`best_friend_id\` integer, \`invited_by\` integer,
\tFOREIGN KEY (\`best_friend_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE no action,
\tFOREIGN KEY (\`invited_by\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE no action);
INSERT INTO "users" ("id","name","best_friend_id","invited_by") VALUES(1,'Anna, (admin)',2,NULL);
INSERT INTO "users" ("id","name","best_friend_id","invited_by") VALUES(2,'Bo','1',1);`
    const restore = restoreOrder(export_)
      .split("\n")
      .filter((line) => !/^PRAGMA defer_foreign_keys/i.test(line))
      .join("\n")
    const db = new DatabaseSync(":memory:")
    db.exec("PRAGMA foreign_keys = ON")
    db.exec(restore)
    expect(db.prepare("SELECT * FROM users ORDER BY id").all()).toEqual([
      { id: 1, name: "Anna, (admin)", best_friend_id: 2, invited_by: null },
      { id: 2, name: "Bo", best_friend_id: 1, invited_by: 1 },
    ])
    expect(db.prepare("SELECT * FROM posts").all()).toEqual([
      { id: 7, author_id: 2 },
    ])
  })
})
