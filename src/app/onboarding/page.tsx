import { redirect } from "next/navigation";
import {
  getCurrentTenant,
  getCurrentUser,
  getUserTenants,
  isReceptionistModeActive,
} from "@/lib/auth";
import { receptionistHomePath } from "@/lib/receptionist";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import OnboardingForm from "./form";
import { canCreateBranchForExistingPlans } from "@/lib/plans";
import Link from "next/link";

export default async function OnboardingPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  if (await isReceptionistModeActive()) {
    const tenant = await getCurrentTenant();
    redirect(
      tenant ? receptionistHomePath(tenant) : "/dashboard/agendamentos",
    );
  }

  const userTenants = await getUserTenants(user.id);
  const isFirst = userTenants.length === 0;
  const branchBlocked = !canCreateBranchForExistingPlans(
    userTenants
      .filter((t) => t.role === "owner")
      .map((t) => t.tenant.plan),
  );
  const businessName = isFirst ? null : userTenants[0].tenant.name;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md rounded-2xl border-0 bg-surface text-surface-foreground shadow-xl shadow-black/20">
        <CardHeader>
          <CardTitle className="text-center text-2xl">
            {isFirst ? "Crie seu estabelecimento" : "Nova filial"}
          </CardTitle>
          <CardDescription className="text-center text-gray-400">
            {isFirst
              ? "Antes de começar, cadastre sua barbearia ou salão. Você será o dono deste estabelecimento."
              : "Cadastre uma nova filial do seu negócio. Você será o dono dela e poderá alternar entre as filiais na sidebar."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {branchBlocked ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-gray-300">
                O plano Essencial inclui uma filial só. Para abrir outra
                filial, é preciso subir para o plano Profissional — fale
                com o Lucas.
              </p>
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
              >
                Voltar para o painel
              </Link>
            </div>
          ) : (
            <OnboardingForm isFirst={isFirst} businessName={businessName} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
