import { getCurrentTenantRole, requireCurrentTenant } from "@/lib/auth";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import CommissionForm from "./commission-form";

export default async function SettingsPage() {
  const tenant = await requireCurrentTenant();
  const role = await getCurrentTenantRole();
  const isOwner = role === "owner";

  if (!tenant.financeEnabled) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold">Configurações</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Ajustes do estabelecimento.
          </p>
        </div>

        <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
          <CardContent className="px-4 py-12 text-center">
            <p className="font-medium">
              O módulo Financeiro não está incluído no plano deste
              estabelecimento
            </p>
            <p className="mt-1 text-sm text-gray-400">
              Quem define os módulos é o Lucas, na hora da contratação do
              sistema. Sem o Financeiro, não há nada para configurar aqui.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Configurações</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Ajustes do estabelecimento {tenant.name} — {tenant.branchLabel}.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Comissão</CardTitle>
        </CardHeader>
        <CardContent>
          {isOwner ? (
            <CommissionForm
              commissionEnabled={tenant.commissionEnabled}
              commissionMode={tenant.commissionMode}
            />
          ) : (
            <p className="text-sm text-gray-300">
              A comissão está{" "}
              {tenant.commissionEnabled ? "ligada" : "desligada"} neste
              estabelecimento. Modo:{" "}
              {tenant.commissionMode === "stacked"
                ? "fixa + adicional"
                : "taxa única"}
              . Só o dono pode alterar.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
