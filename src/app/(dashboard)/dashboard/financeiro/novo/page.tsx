import Link from "next/link";
import { redirect } from "next/navigation";
import { isReceptionistModeActive, requireCurrentTenant } from "@/lib/auth";
import { listVisibleProfessionals } from "@/lib/professionals";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import TransactionForm from "../form";
import { createTransactionAction } from "../actions";
import { effectiveFinanceScope } from "@/lib/receptionist";

export default async function NewTransactionPage() {
  const tenant = await requireCurrentTenant();
  const receptionistMode = await isReceptionistModeActive();
  if (!tenant.financeEnabled) redirect("/dashboard/financeiro");

  const professionals = await listVisibleProfessionals(tenant);

  const today = new Date();
  const isoDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/financeiro"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para financeiro
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Novo lançamento</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Registre uma receita avulsa ou uma despesa.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do lançamento</CardTitle>
        </CardHeader>
        <CardContent>
          <TransactionForm
            professionals={professionals.map((professional) => ({
              id: professional.id,
              name: professional.name,
            }))}
            defaultDate={isoDate}
            dailyCash={
              effectiveFinanceScope(tenant.plan, receptionistMode) === "daily"
            }
            action={createTransactionAction}
            submitLabel="Criar lançamento"
          />
        </CardContent>
      </Card>
    </div>
  );
}
