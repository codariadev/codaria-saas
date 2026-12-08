import { db } from "@/db";
import { professionalTenants, professionals } from "@/db/schema";
import { and, asc, eq, inArray, notInArray, or } from "drizzle-orm";

type Professional = typeof professionals.$inferSelect;

export async function listVisibleProfessionals(tenantId: string): Promise<Professional[]> {
    const linked = await db.select({ professionalId: professionalTenants.professionalId }).from(professionalTenants).where(eq(professionalTenants.tenantId, tenantId));
    const linkedIds = linked.map((row) => row.professionalId);

    const allLinked = await db
        .select({ professionalId: professionalTenants.professionalId })
        .from(professionalTenants);
    const allLinkedIds = allLinked.map((row) => row.professionalId);

    const rows = await db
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

export async function countVisibleProfessionals(
    tenantId: string
): Promise<number> {
    const rows = await listVisibleProfessionals(tenantId);
    return rows.length;
}

export async function getVisibleProfessional(
  tenantId: string,
  professionalId: string,
): Promise<Professional | null> {
  const [row] = await db
    .select()
    .from(professionals)
    .where(eq(professionals.id, professionalId));
  if (!row) return null;

  const links = await db
    .select()
    .from(professionalTenants)
    .where(eq(professionalTenants.professionalId, professionalId));

  if (links.length === 0) return row.tenantId === tenantId ? row : null;
  return links.some((link) => link.tenantId === tenantId) ? row : null;
}

export async function getProfessionalTenantIds(
  professionalId: string,
): Promise<string[]> {
  const links = await db
    .select({ tenantId: professionalTenants.tenantId })
    .from(professionalTenants)
    .where(eq(professionalTenants.professionalId, professionalId));
  return links.map((link) => link.tenantId);
}