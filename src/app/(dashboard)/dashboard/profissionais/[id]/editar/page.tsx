import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser, getUserTenants, requireCurrentTenant } from "@/lib/auth";
import {
  getProfessionalTenantIds,
  getVisibleProfessional,
} from "@/lib/professionals";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ProfessionalForm from "../../form";
import { updateProfessionalAction } from "../../actions";

export default async function EditProfessionalPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tenant = await requireCurrentTenant();
  const user = await getCurrentUser();

  const professional = await getVisibleProfessional(tenant, id);
  if (!professional) notFound();

  const userTenants = user ? await getUserTenants(user.id) : [];
  const branches = userTenants.map((t) => ({
    id: t.tenant.id,
    name: t.tenant.name,
    branchLabel: t.tenant.branchLabel,
  }));
  const canMarkOwner = userTenants.some(
    (t) => t.tenant.id === tenant.id && t.role === "owner",
  );

  const linkedIds = await getProfessionalTenantIds(tenant, professional.id);
  const selectedTenantIds =
    linkedIds.length > 0 ? linkedIds : [professional.tenantId];

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/profissionais"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para profissionais
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Editar profissional</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Alterando {professional.name}.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do profissional</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfessionalForm
            initial={professional}
            branches={branches}
            selectedTenantIds={selectedTenantIds}
            canMarkOwner={canMarkOwner}
            action={updateProfessionalAction}
            submitLabel="Salvar alterações"
          />
        </CardContent>
      </Card>
    </div>
  );
}