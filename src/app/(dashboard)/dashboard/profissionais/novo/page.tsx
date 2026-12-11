import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ProfessionalForm from "../form";
import { createProfessionalAction } from "../actions";
import { getCurrentUser, getUserTenants, requireCurrentTenant } from "@/lib/auth";

export default async function NewProfessionalPage() {
  const tenant = await requireCurrentTenant();
  const user = await getCurrentUser();
  const userTenants = user ? await getUserTenants(user.id) : [];
  const branches = userTenants.map((t) => ({
    id: t.tenant.id,
    name: t.tenant.name,
    branchLabel: t.tenant.branchLabel,
  }));
  const canMarkOwner = userTenants.some(
    (t) => t.tenant.id === tenant.id && t.role === "owner",
  );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/profissionais"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para profissionais
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Novo profissional</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Cadastre quem atende neste estabelecimento.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do profissional</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfessionalForm
            branches={branches}
            selectedTenantIds={[tenant.id]}
            canMarkOwner={canMarkOwner}
            action={createProfessionalAction}
            submitLabel="Criar profissional"
          />
        </CardContent>
      </Card>
    </div>
  );
}