import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { clients } from "@/db/schema";
import { requireCurrentTenant } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ClientForm from "../../form";
import { updateClientAction } from "../../actions";
import { getTenantDb } from "@/lib/tenant-db";

export default async function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant)

  const [client] = await tenantDb
    .select()
    .from(clients)
    .where(and(eq(clients.id, id), eq(clients.tenantId, tenant.id)));

  if (!client) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/clientes"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para clientes
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Editar cliente</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Alterando {client.name}.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do cliente</CardTitle>
        </CardHeader>
        <CardContent>
          <ClientForm
            initial={client}
            action={updateClientAction}
            submitLabel="Salvar alterações"
          />
        </CardContent>
      </Card>
    </div>
  );
}
