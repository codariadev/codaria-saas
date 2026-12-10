import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import * as schema from "@/db/schema";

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
  status: "already-tracked" | "baselined" | "fresh";
  registered: number;
  total: number;
  missingTables: string[];
};

async function findMissingTables(sql: postgres.Sql): Promise<string[]> {
  const [check] = await sql`
    SELECT
      to_regclass('public.tenants') AS tenants,
      to_regclass('public.users') AS users,
      to_regclass('public.memberships') AS memberships,
      to_regclass('public.services') AS services,
      to_regclass('public.professionals') AS professionals,
      to_regclass('public.clients') AS clients,
      to_regclass('public.appointments') AS appointments,
      to_regclass('public.transactions') AS transactions,
      to_regclass('public.products') AS products
  `;
  return EXPECTED_TABLES.filter((table) => check[table] === null);
}

export async function listMissingTables(
  databaseUrl: string,
): Promise<string[]> {
  const client = postgres(databaseUrl, { max: 1 });
  try {
    return await findMissingTables(client);
  } finally {
    await client.end();
  }
}

export async function ensureMigrationsBaseline(
  databaseUrl: string,
): Promise<BaselineResult> {
  const client = postgres(databaseUrl, { max: 1 });
  try {
    await client`CREATE SCHEMA IF NOT EXISTS "drizzle"`;
    await client`CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`;
    await client`DELETE FROM "drizzle"."__drizzle_migrations" WHERE created_at IS NULL`;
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
    const rows =
      await client`SELECT hash, created_at FROM "drizzle"."__drizzle_migrations"`;
    const tracked = new Set(rows.map((row) => Number(row.created_at)));
    const missingEntries = journal.entries.filter(
      (entry) => !tracked.has(entry.when),
    );
    const missingTables = await findMissingTables(client);
    if (missingTables.length > 0) {
      return {
        status: "fresh",
        registered: 0,
        total: journal.entries.length,
        missingTables,
      };
    }
    for (const entry of missingEntries) {
      const sqlText = readFileSync(`./drizzle/${entry.tag}.sql`, "utf8");
      const hash = createHash("sha256").update(sqlText).digest("hex");
      await client`INSERT INTO "drizzle"."__drizzle_migrations" (hash, created_at) VALUES (${hash}, ${entry.when})`;
    }
    return {
      status: missingEntries.length > 0 ? "baselined" : "already-tracked",
      registered: missingEntries.length,
      total: journal.entries.length,
      missingTables: [],
    };
  } finally {
    await client.end();
  }
}
