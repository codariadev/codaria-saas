import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import * as schema from "@/db/schema";

/**
 * Testa se uma conexão Postgres responde. Não joga erro para cima:
 * devolve false quando não conecta (senha/host errados, banco fora).
 */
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

/**
 * Aplica o schema (migrations do Drizzle) num banco de cliente.
 * Usado ao criar um cliente dedicado: o banco chega vazio e precisa
 * das tabelas (services, professionals, clients, appointments...).
 *
 * `migrationsFolder` é relativo à raiz do projeto (de onde roda o
 * `next dev` / `pnpm`). Na Vercel, a pasta `drizzle/` precisa estar
 * disponível em runtime — se não estiver, a migration roda por
 * script (`drizzle-kit push` com o DATABASE_URL do cliente).
 */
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
