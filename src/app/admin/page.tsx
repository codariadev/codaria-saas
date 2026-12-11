import {
  listAllTenants,
  listPendingChargesByTenant,
  type AdminTenantRow,
} from "@/lib/admin";
import AdminClientList, { type AdminClientGroup } from "./client-list";

function groupTenants(rows: AdminTenantRow[]): AdminClientGroup[] {
  const groups = new Map<string, AdminClientGroup>();
  for (const row of rows) {
    const key = `${row.ownerEmail.toLowerCase()}|${row.name.toLowerCase()}`;
    const group = groups.get(key);
    if (group) {
      group.branches.push(row);
    } else {
      groups.set(key, {
        key,
        name: row.name,
        ownerEmail: row.ownerEmail,
        branches: [row],
      });
    }
  }
  return [...groups.values()];
}

export default async function AdminPage() {
  const tenants = await listAllTenants();
  const clients = groupTenants(tenants);
  const chargesByTenant = await listPendingChargesByTenant();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Clientes</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {clients.length === 0
            ? "Nenhum cliente cadastrado ainda."
            : `${clients.length} ${clients.length === 1 ? "cliente" : "clientes"} — ${tenants.length} ${tenants.length === 1 ? "estabelecimento" : "estabelecimentos"}.`}
        </p>
      </div>

      <AdminClientList clients={clients} chargesByTenant={chargesByTenant} />
    </div>
  );
}
