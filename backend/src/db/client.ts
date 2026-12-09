import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";

export type ZenithDatabase = Database.Database;

export function openDatabase(path: string): ZenithDatabase {
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  }

  const db = new Database(path, { timeout: 5000 });
  try {
    db.pragma("foreign_keys = ON");
    db.pragma("journal_mode = WAL");
    db.transaction(() => {
      db.exec(schema);
      const info = db.pragma("table_info(messages)") as { name: string }[];
      const columns = new Set(info.map(({ name }) => name));
      // Preserve model labels for new replies when upgrading an existing workspace.
      if (!columns.has("model_name")) db.exec("ALTER TABLE messages ADD COLUMN model_name TEXT");
      if (!columns.has("model_badge")) {
        db.exec("ALTER TABLE messages ADD COLUMN model_badge TEXT CHECK (model_badge IN ('Beta', 'New', 'Pro', 'Experimental'))");
      }
    }).immediate();
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
