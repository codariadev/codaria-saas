import { db } from "@/db";
import { memberships, tenants } from "@/db/schema";
import { eq } from "drizzle-orm";


export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

export async function getTenantBySlug(slug: string) {
  const [tenant] = await db
    .select()
    .from(tenants)
    .where(eq(tenants.slug, slug));
  return tenant ?? null;
}


export async function createTenantWithOwner(input: {
  name: string;
  branchLabel: string;
  slug: string;
  phone?: string | null;
  address?: string | null;
  ownerId: string;
}) {
  const existing = await getTenantBySlug(input.slug);
  if (existing) return null;

  const tenant = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(tenants)
      .values({
        name: input.name,
        branchLabel: input.branchLabel,
        slug: input.slug,
        phone: input.phone ?? null,
        address: input.address ?? null,
      })
      .returning();

    await tx.insert(memberships).values({
      userId: input.ownerId,
      tenantId: created.id,
      role: "owner",
    });

    return created;
  });

  return tenant;
}
