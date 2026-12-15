import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import path from "path";
import fs from "fs";
import * as schema from "./schema";

type DbInstance = ReturnType<typeof drizzlePg<typeof schema>>;

declare global {
  // eslint-disable-next-line no-var
  var __ompsDb: DbInstance | undefined;
  // eslint-disable-next-line no-var
  var __ompsRawExec: ((sql: string) => Promise<void>) | undefined;
  // eslint-disable-next-line no-var
  var __ompsInitialized: Promise<void> | undefined;
}

function createDb(): { db: DbInstance; execSql: (sql: string) => Promise<void> } {
  const databaseUrl = process.env.DATABASE_URL;

  if (databaseUrl && databaseUrl.trim().length > 0) {
    const pool = new Pool({
      connectionString: databaseUrl,
      ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false },
    });
    const db = drizzlePg(pool, { schema });
    return {
      db,
      execSql: async (sql: string) => {
        await pool.query(sql);
      },
    };
  }

  // Embedded local PostgreSQL (PGlite) for zero-config local persistence & tests
  const dataDir =
    process.env.PGLITE_DATA_DIR === "memory://"
      ? undefined
      : path.resolve(process.cwd(), process.env.PGLITE_DATA_DIR || "./data/pgdata");

  if (dataDir) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const client = dataDir ? new PGlite(dataDir) : new PGlite();
  const db = drizzlePglite(client, { schema }) as unknown as DbInstance;

  return {
    db,
    execSql: async (sql: string) => {
      await client.exec(sql);
    },
  };
}

export function getDb(): DbInstance {
  if (!globalThis.__ompsDb) {
    const created = createDb();
    globalThis.__ompsDb = created.db;
    globalThis.__ompsRawExec = created.execSql;
  }
  return globalThis.__ompsDb;
}

export async function execRawSql(sql: string): Promise<void> {
  if (!globalThis.__ompsRawExec) {
    getDb();
  }
  await globalThis.__ompsRawExec!(sql);
}

export const db = new Proxy({} as DbInstance, {
  get(_target, prop) {
    const instance = getDb();
    return (instance as unknown as Record<string | symbol, unknown>)[prop];
  },
});

export * from "./schema";
