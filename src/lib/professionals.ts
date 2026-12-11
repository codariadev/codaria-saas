import { getTenantDb, type TenantDbRef } from "@/lib/tenant-db";
import { professionalTenants, professionals } from "@/db/schema";
import { and, asc, eq, inArray, notInArray, or } from "drizzle-orm";

type Professional = typeof professionals.$inferSelect;

export async function listVisibleProfessionals(
  tenant: TenantDbRef,
): Promise<Professional[]> {
    const tenantDb = getTenantDb(tenant);
    const tenantId = tenant.id;

    const linked = await tenantDb.select({ professionalId: professionalTenants.professionalId }).from(professionalTenants).where(eq(professionalTenants.tenantId, tenantId));
    const linkedIds = linked.map((row) => row.professionalId);

    const allLinked = await tenantDb
        .select({ professionalId: professionalTenants.professionalId })
        .from(professionalTenants);
    const allLinkedIds = allLinked.map((row) => row.professionalId);

    const rows = await tenantDb
        .select()
        .from(professionals)
        .where(
            or(
                linkedIds.length > 0
                    ? inArray(professionals.id, linkedIds)
                    : undefined,
                and(
                    eq(professionals.tenantId, tenantId),
                    allLinkedIds.length > 0
                        ? notInArray(professionals.id, allLinkedIds)
                        : undefined,
                ),
            ),
        )
        .orderBy(asc(professionals.name));

    return rows;
}

export function countTeamMembers(
    usersCount: number,
    visibleProfessionals: { userId: string | null }[],
): number {
    return (
        usersCount +
        visibleProfessionals.filter((professional) => !professional.userId)
            .length
    );
}

export async function getVisibleProfessional(
  tenant: TenantDbRef,
  professionalId: string,
): Promise<Professional | null> {
  const tenantDb = getTenantDb(tenant);
  const tenantId = tenant.id;

  const [row] = await tenantDb
    .select()
    .from(professionals)
    .where(eq(professionals.id, professionalId));
  if (!row) return null;

  const links = await tenantDb
    .select()
    .from(professionalTenants)
    .where(eq(professionalTenants.professionalId, professionalId));

  if (links.length === 0) return row.tenantId === tenantId ? row : null;
  return links.some((link) => link.tenantId === tenantId) ? row : null;
}

export async function getProfessionalTenantIds(
  tenant: TenantDbRef,
  professionalId: string,
): Promise<string[]> {
  const tenantDb = getTenantDb(tenant);
  const links = await tenantDb
    .select({ tenantId: professionalTenants.tenantId })
    .from(professionalTenants)
    .where(eq(professionalTenants.professionalId, professionalId));
  return links.map((link) => link.tenantId);
}
