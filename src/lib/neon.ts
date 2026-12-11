import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import * as schema from "@/db/schema";
import {
  MIGRATION_SYNC_SPEC_BY_TAG,
  MIGRATION_SYNC_SPECS,
  planMigrationSync,
  type MigrationState,
  type MigrationSyncStatus,
} from "@/lib/migration-sync";

export async function testConnection(databaseUrl: string): Promise<boolean> {
  const sql = postgres(databaseUrl, { max: 1, connect_timeout: 5 });
  try {
    await sql`select 1`;
    return true;
  } catch {
    return false;
  } finally {
    await sql.end();
  }
}

export async function migrateTenantDb(databaseUrl: string): Promise<void> {
  const client = postgres(databaseUrl, { max: 1 });
  try {
    const tenantDb = drizzle(client, { schema });
    await migrate(tenantDb, { migrationsFolder: "./drizzle" });
  } finally {
    await client.end();
  }
}

const NEON_API_BASE = "https://console.neon.tech/api/v2";

function neonAuthHeaders(): Record<string, string> {
  const key = process.env.NEON_API_KEY;
  if (!key) {
    throw new Error(
      "NEON_API_KEY não configurada no .env — o provisionamento automático precisa dela.",
    );
  }
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

async function neonJson(path: string, init?: RequestInit) {
  const res = await fetch(`${NEON_API_BASE}${path}`, init);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Neon API (${res.status}): ${text.slice(0, 200) || res.statusText}`,
    );
  }
  return res.json();
}

type NeonBranch = { id: string; default?: boolean };
type NeonRole = { name: string; password?: string };

export async function provisionDatabase(
  databaseName: string,
): Promise<string> {
  const projectId = process.env.NEON_PROJECT_ID;
  if (!projectId) {
    throw new Error(
      "NEON_PROJECT_ID não configurado no .env — o provisionamento automático precisa dele.",
    );
  }
  const headers = neonAuthHeaders();

  const branchesData = await neonJson(`/projects/${projectId}/branches`, {
    headers,
  });
  const branches: NeonBranch[] = branchesData.branches ?? [];
  const branch = branches.find((b) => b.default) ?? branches[0];
  if (!branch) {
    throw new Error("Neon API: nenhuma branch encontrada no projeto.");
  }

  const roleName = `tenant_${databaseName.replace(/[^a-z0-9]/g, "_")}`.slice(
    0,
    63,
  );
  const roleData = await neonJson(
    `/projects/${projectId}/branches/${branch.id}/roles`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ role: { name: roleName } }),
    },
  );
  const role: NeonRole = roleData.role;
  if (!role?.password) {
    throw new Error("Neon API: não devolveu a senha do role criado.");
  }

  await neonJson(
    `/projects/${projectId}/branches/${branch.id}/databases`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        database: { name: databaseName, owner_name: roleName },
      }),
    },
  );

  const projectData = await neonJson(`/projects/${projectId}`, { headers });
  const uri: string | undefined =
    projectData.project?.connection_uris?.[0]?.connection_uri;
  if (!uri) {
    throw new Error(
      "Neon API: não encontrei a connection string do projeto.",
    );
  }
  const url = new URL(uri);
  url.username = roleName;
  url.password = role.password;
  url.pathname = `/${databaseName}`;
  return url.toString();
}

const EXPECTED_TABLES = [
  "tenants",
  "users",
  "memberships",
  "services",
  "professionals",
  "clients",
  "appointments",
  "transactions",
  "products",
];

export type BaselineResult = {
  status: MigrationSyncStatus;
  registered: number;
  repaired: number;
  pendingMigrator: number;
  total: number;
  missingTables: string[];
  repairedTags: string[];
};

async function findPresentObjectKeys(
  sql: postgres.Sql,
): Promise<Set<string>> {
  const tables = await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public'
  `;
  const columns = await sql`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = 'public'
  `;
  const indexes = await sql`
    SELECT indexname FROM pg_indexes WHERE schemaname = 'public'
  `;
  const keys = new Set<string>();
  for (const row of tables) keys.add(`table:${row.table_name}`);
  for (const row of columns) {
    keys.add(`column:${row.table_name}.${row.column_name}`);
  }
  for (const row of indexes) keys.add(`index:${row.indexname}`);
  return keys;
}

function missingObjectLabels(presentKeys: Set<string>): string[] {
  return MIGRATION_SYNC_SPECS.flatMap((spec) =>
    spec.objects
      .filter((object) => !presentKeys.has(object.key))
      .map((object) => object.label),
  );
}

export async function listMissingMigrationObjects(
  databaseUrl: string,
): Promise<string[]> {
  const client = postgres(databaseUrl, { max: 1 });
  try {
    return missingObjectLabels(await findPresentObjectKeys(client));
  } finally {
    await client.end();
  }
}

export async function ensureMigrationsBaseline(
  databaseUrl: string,
): Promise<BaselineResult> {
  const client = postgres(databaseUrl, { max: 1 });
  try {
    const journal = JSON.parse(
      readFileSync("./drizzle/meta/_journal.json", "utf8"),
    ) as {
      entries: { tag: string; when: number }[];
    };
    if (journal.entries.length === 0) {
      throw new Error(
        "Journal de migrations vazio em ./drizzle/meta/_journal.json",
      );
    }
    const [journalTable] = await client`
      SELECT to_regclass('drizzle.__drizzle_migrations') AS regclass
    `;
    const tracked = new Set<number>();
    if (journalTable.regclass !== null) {
      await client`DELETE FROM "drizzle"."__drizzle_migrations" WHERE created_at IS NULL`;
      const rows =
        await client`SELECT created_at FROM "drizzle"."__drizzle_migrations"`;
      for (const row of rows) tracked.add(Number(row.created_at));
    }
    const presentKeys = await findPresentObjectKeys(client);
    const states: MigrationState[] = journal.entries.map((entry) => {
      const spec = MIGRATION_SYNC_SPEC_BY_TAG.get(entry.tag);
      if (!spec) {
        return {
          tag: entry.tag,
          when: entry.when,
          tracked: tracked.has(entry.when),
          known: false,
          objectsPresent: null,
          missingObjects: [],
        };
      }
      const missing = spec.objects.filter(
        (object) => !presentKeys.has(object.key),
      );
      return {
        tag: entry.tag,
        when: entry.when,
        tracked: tracked.has(entry.when),
        known: true,
        objectsPresent: missing.length === 0,
        missingObjects: missing.map((object) => object.label),
      };
    });
    const plan = planMigrationSync(states);
    const missingTables = EXPECTED_TABLES.filter(
      (table) => !presentKeys.has(`table:${table}`),
    );
    if (plan.status === "fresh" || plan.status === "already-tracked") {
      return {
        status: plan.status,
        registered: 0,
        repaired: 0,
        pendingMigrator: plan.pendingMigrator,
        total: plan.total,
        missingTables,
        repairedTags: [],
      };
    }
    const repairedTags: string[] = [];
    for (const entry of plan.entries) {
      if (entry.action !== "repair" && entry.action !== "repair-register") {
        continue;
      }
      const spec = MIGRATION_SYNC_SPEC_BY_TAG.get(entry.tag);
      if (!spec) continue;
      for (const object of spec.objects) {
        if (!presentKeys.has(object.key)) {
          await client.unsafe(object.repair);
        }
      }
      repairedTags.push(entry.tag);
    }
    const toRegister = plan.entries.filter(
      (entry) =>
        entry.action === "register" || entry.action === "repair-register",
    );
    if (toRegister.length > 0) {
      await client`CREATE SCHEMA IF NOT EXISTS "drizzle"`;
      await client`CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`;
      for (const entry of toRegister) {
        const sqlText = readFileSync(`./drizzle/${entry.tag}.sql`, "utf8");
        const hash = createHash("sha256").update(sqlText).digest("hex");
        await client`INSERT INTO "drizzle"."__drizzle_migrations" (hash, created_at) VALUES (${hash}, ${entry.when})`;
      }
    }
    return {
      status: plan.status,
      registered: plan.registered,
      repaired: plan.repaired,
      pendingMigrator: plan.pendingMigrator,
      total: plan.total,
      missingTables,
      repairedTags,
    };
  } finally {
    await client.end();
  }
}
