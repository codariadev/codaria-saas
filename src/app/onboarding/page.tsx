import { redirect } from "next/navigation";
import { getCurrentUser, getUserTenants } from "@/lib/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import OnboardingForm from "./form";

/**
 * Onboarding de estabelecimento. Quem entra no dashboard sem nenhum
 * vínculo cai aqui para criar a primeira filial; quem já tem filiais usa
 * o mesmo fluxo (link "Nova filial" na sidebar) para criar outra.
 */
export default async function OnboardingPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  const userTenants = await getUserTenants(user.id);
  const isFirst = userTenants.length === 0;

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
          <OnboardingForm isFirst={isFirst} />
        </CardContent>
      </Card>
    </div>
  );
}
