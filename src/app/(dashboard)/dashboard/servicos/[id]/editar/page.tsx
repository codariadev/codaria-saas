import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { services } from "@/db/schema";
import { requireCurrentTenant } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ServiceForm from "../../form";
import { updateServiceAction } from "../../actions";
import { getTenantDb } from "@/lib/tenant-db";

export default async function EditServicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);

  const [service] = await tenantDb
    .select()
    .from(services)
    .where(and(eq(services.id, id), eq(services.tenantId, tenant.id)));

  if (!service) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/servicos"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para serviços
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Editar serviço</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Alterando {service.name}.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do serviço</CardTitle>
        </CardHeader>
        <CardContent>
          <ServiceForm
            initial={service}
            action={updateServiceAction}
            submitLabel="Salvar alterações"
          />
        </CardContent>
      </Card>
    </div>
  );
}
