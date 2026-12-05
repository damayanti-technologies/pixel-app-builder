import { DatabaseSync } from "node:sqlite";
import { mkdirSync, chmodSync } from "node:fs";
import { resolve } from "node:path";
export const root = resolve(process.env.DATA_DIR || "data");
process.umask(0o077);
mkdirSync(root, { recursive: true });
chmodSync(root, 0o700);
export const db = new DatabaseSync(resolve(root, "jobs.sqlite"));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,token TEXT,package TEXT UNIQUE,details TEXT,state TEXT,expires INTEGER,size INTEGER);
CREATE TABLE IF NOT EXISTS limits(ip TEXT PRIMARY KEY,n INTEGER,expires INTEGER);`);

db.exec("BEGIN IMMEDIATE");
try {
  if (
    db
      .prepare("SELECT sql FROM sqlite_master WHERE name='jobs'")
      .get()
      .sql.includes("package TEXT UNIQUE")
  ) {
    db.exec(
      "ALTER TABLE jobs RENAME TO jobs_old; CREATE TABLE jobs(id TEXT PRIMARY KEY,token TEXT,package TEXT,details TEXT,state TEXT,expires INTEGER,size INTEGER); INSERT INTO jobs SELECT * FROM jobs_old; DROP TABLE jobs_old",
    );
  }
  db.exec(
    "CREATE TABLE IF NOT EXISTS versions(package TEXT PRIMARY KEY,version INTEGER); COMMIT",
  );
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
