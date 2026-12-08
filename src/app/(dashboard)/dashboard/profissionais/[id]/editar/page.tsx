import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { professionals } from "@/db/schema";
import { requireCurrentTenant } from "@/lib/auth";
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

  const [professional] = await db
    .select()
    .from(professionals)
    .where(
      and(
        eq(professionals.id, id),
        eq(professionals.tenantId, tenant.id),
      ),
    );

  if (!professional) notFound();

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
            action={updateProfessionalAction}
            submitLabel="Salvar alterações"
          />
        </CardContent>
      </Card>
    </div>
  );
}
