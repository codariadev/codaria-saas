export type PlanId = "essencial" | "profissional";

export type PlanModule = "finance" | "pdv" | "scheduling" | "whatsapp";

export const ESSENCIAL_ACTIVE_PROFESSIONAL_LIMIT = 2;

export function normalizePlan(plan: string | null | undefined): PlanId {
  return plan === "profissional" ? "profissional" : "essencial";
}

export function canCreateBranch(plan: string | null | undefined): boolean {
  return normalizePlan(plan) === "profissional";
}

export function canCreateBranchForExistingPlans(
  existingPlans: (string | null | undefined)[],
): boolean {
  if (existingPlans.length === 0) return true;
  return existingPlans.some((plan) => canCreateBranch(plan));
}

export function activeProfessionalLimit(
  plan: string | null | undefined,
): number | null {
  return normalizePlan(plan) === "essencial"
    ? ESSENCIAL_ACTIVE_PROFESSIONAL_LIMIT
    : null;
}

export function countActiveProfessionals(
  professionals: { active: boolean }[],
): number {
  return professionals.filter((professional) => professional.active).length;
}

export function exceedsActiveProfessionalLimit(
  plan: string | null | undefined,
  activeCountAfter: number,
): boolean {
  const limit = activeProfessionalLimit(plan);
  return limit !== null && activeCountAfter > limit;
}

export function isModuleAllowedForPlan(
  plan: string | null | undefined,
  module: PlanModule,
): boolean {
  if (normalizePlan(plan) === "profissional") return true;
  return module === "finance" || module === "scheduling";
}

export function applyPlanModuleLimits(
  plan: string | null | undefined,
  modules: { pdvEnabled: boolean; whatsappEnabled: boolean },
): { pdvEnabled: boolean; whatsappEnabled: boolean } {
  return {
    pdvEnabled:
      modules.pdvEnabled && isModuleAllowedForPlan(plan, "pdv"),
    whatsappEnabled:
      modules.whatsappEnabled && isModuleAllowedForPlan(plan, "whatsapp"),
  };
}

export function financeScope(
  plan: string | null | undefined,
): "daily" | "full" {
  return normalizePlan(plan) === "essencial" ? "daily" : "full";
}

export function canAccessReports(
  plan: string | null | undefined,
): boolean {
  return normalizePlan(plan) === "profissional";
}
