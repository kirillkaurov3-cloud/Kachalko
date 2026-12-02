import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

const schema = new URL('../drizzle/', import.meta.url);
const migrations = readdirSync(schema)
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => readFileSync(new URL(name, schema), 'utf8'));
const execute = Symbol('execute');

export function localDatabase(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  let {user_version: version} = db.prepare('PRAGMA user_version').get();
  const priorDatabase = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'profiles'").get();
  if (!version && priorDatabase) version = 1;
  if (version < migrations.length) {
    transaction(() => {
      for (const migration of migrations.slice(version)) db.exec(migration);
      db.exec('PRAGMA user_version = ' + migrations.length);
    });
  }

  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      const bind = (...values) => ({
        first: async () => statement.get(...values) ?? null,
        all: async () => ({results: statement.all(...values)}),
        run: async () => ({meta: statement.run(...values)}),
        [execute]() {
          if (statement.columns().length) return {results: statement.all(...values)};
          return {results: [], meta: statement.run(...values)};
        },
        bind,
      });
      return bind();
    },
    batch: async (statements) => transaction(() => statements.map((statement) => statement[execute]())),
    close: () => db.close(),
  };
}
