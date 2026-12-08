import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { decryptText } from "@/lib/encryption";

export type TenantDbRef = {
  id: string;
  dbMode: string;
  dbUrlEncrypted: string | null;
};

const clients = new Map<string, typeof db>();
export function getTenantDb(tenant: TenantDbRef) {
  if (tenant.dbMode !== "dedicated" || !tenant.dbUrlEncrypted) {
    return db;
  }

  const cached = clients.get(tenant.id);
  if (cached) return cached;

  const connectionString = decryptText(tenant.dbUrlEncrypted);
  const client = postgres(connectionString, { max: 5 });
  const tenantDb = drizzle(client, { schema });
  clients.set(tenant.id, tenantDb);
  return tenantDb;
}
