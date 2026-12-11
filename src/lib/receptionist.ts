import { financeScope } from "@/lib/plans";

export type ReceptionistAction =
  | "create-appointment"
  | "update-appointment"
  | "cancel-appointment"
  | "complete-appointment"
  | "create-transaction"
  | "delete-transaction"
  | "update-commission-settings"
  | "finalize-sale"
  | "complete-without-sale"
  | "create-client"
  | "update-client"
  | "delete-client"
  | "create-service"
  | "update-service"
  | "delete-service"
  | "create-professional"
  | "update-professional"
  | "delete-professional"
  | "create-product"
  | "update-product"
  | "delete-product"
  | "update-establishment"
  | "billing"
  | "create-branch"
  | "switch-branch"
  | "toggle-receptionist-mode"
  | "logout";

const ALLOWED_ACTIONS = new Set<ReceptionistAction>([
  "create-appointment",
  "update-appointment",
  "cancel-appointment",
  "create-transaction",
  "finalize-sale",
  "complete-without-sale",
  "create-client",
  "update-client",
  "toggle-receptionist-mode",
  "logout",
]);

export const RECEPTIONIST_BLOCKED_MESSAGE =
  "Esta ação não está disponível no modo recepcionista. Peça ao dono para sair do modo com a senha dele.";

export function isReceptionistActionAllowed(
  action: ReceptionistAction,
): boolean {
  return ALLOWED_ACTIONS.has(action);
}

export function isReceptionistRouteAllowed(pathname: string): boolean {
  return (
    pathname === "/dashboard/agendamentos" ||
    pathname.startsWith("/dashboard/agendamentos/") ||
    pathname === "/dashboard/financeiro" ||
    pathname.startsWith("/dashboard/financeiro/") ||
    pathname === "/dashboard/pdv" ||
    pathname.startsWith("/dashboard/pdv/") ||
    pathname === "/dashboard/clientes" ||
    pathname.startsWith("/dashboard/clientes/")
  );
}

export function receptionistHomePath(modules: {
  schedulingEnabled: boolean;
  financeEnabled: boolean;
}): string {
  return modules.schedulingEnabled
    ? "/dashboard/agendamentos"
    : "/dashboard/financeiro";
}

export function effectiveFinanceScope(
  plan: string | null | undefined,
  receptionistMode: boolean,
): "daily" | "full" {
  return receptionistMode ? "daily" : financeScope(plan);
}
