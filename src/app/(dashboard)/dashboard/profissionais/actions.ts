"use server"

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { professionalTenants, professionals } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  getCurrentUser,
  getUserTenants,
  receptionistActionError,
  requireCurrentTenant,
} from "@/lib/auth";
import { getTenantDb } from "@/lib/tenant-db";
import {
  getVisibleProfessional,
  listVisibleProfessionals,
} from "@/lib/professionals";
import {
  activeProfessionalLimit,
  countActiveProfessionals,
  exceedsActiveProfessionalLimit,
} from "@/lib/plans";
import { parseCommissionPercent } from "@/lib/finance";

export type ProfessionalFormState = { error?: string } | null;

function readFields(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim() || null,
    active: formData.get("active") === "on",
  };
}

async function readSelectedTenants(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { tenantIds: [] as string[], userTenants: [] };
  const userTenants = await getUserTenants(user.id);
  const ownedTenantIds = userTenants.map((t) => t.tenant.id);
  const selected = [...new Set(formData.getAll("tenantIds").map(String))];
  return {
    tenantIds: selected.filter((id) => ownedTenantIds.includes(id)),
    userTenants,
  };
}

async function checkActiveProfessionalLimit(input: {
  tenant: Awaited<ReturnType<typeof requireCurrentTenant>>;
  userTenants: Awaited<ReturnType<typeof getUserTenants>>;
  selectedTenantIds: string[];
  willBeActive: boolean;
  professionalId?: string;
}): Promise<string | null> {
  if (!input.willBeActive) return null;
  for (const tenantId of input.selectedTenantIds) {
    const branch = input.userTenants.find(
      (t) => t.tenant.id === tenantId,
    )?.tenant;
    if (!branch || activeProfessionalLimit(branch.plan) === null) {
      continue;
    }
    const visible = await listVisibleProfessionals({
      ...input.tenant,
      id: tenantId,
    });
    const activeVisible = visible.filter(
      (professional) => professional.active,
    );
    const alreadyCounted = input.professionalId
      ? activeVisible.some(
          (professional) => professional.id === input.professionalId,
        )
      : false;
    if (alreadyCounted) continue;
    if (
      exceedsActiveProfessionalLimit(
        branch.plan,
        countActiveProfessionals(activeVisible) + 1,
      )
    ) {
      return "O plano Essencial permite até 2 profissionais ativos por filial. Desative um profissional ou suba para o plano Profissional.";
    }
  }
  return null;
}

async function resolveOwnerUserId(
  tenantId: string,
  formData: FormData,
  existingUserId: string | null,
): Promise<string | null> {
  const user = await getCurrentUser();
  if (!user) return existingUserId;
  const userTenants = await getUserTenants(user.id);
  const isOwner = userTenants.some(
    (t) => t.tenant.id === tenantId && t.role === "owner",
  );
  if (!isOwner) return existingUserId;
  return formData.get("isOwner") === "on" ? user.id : null;
}

async function hasOwnerProfessionalConflict(
  tenantDb: ReturnType<typeof getTenantDb>,
  userId: string,
  selectedTenantIds: string[],
  excludeProfessionalId?: string,
): Promise<boolean> {
  const rows = await tenantDb
    .select()
    .from(professionals)
    .where(eq(professionals.userId, userId));
  for (const row of rows) {
    if (row.id === excludeProfessionalId) continue;
    const links = await tenantDb
      .select({ tenantId: professionalTenants.tenantId })
      .from(professionalTenants)
      .where(eq(professionalTenants.professionalId, row.id));
    const visibleTenantIds =
      links.length > 0 ? links.map((link) => link.tenantId) : [row.tenantId];
    if (visibleTenantIds.some((id) => selectedTenantIds.includes(id))) {
      return true;
    }
  }
  return false;
}

export async function createProfessionalAction(
  _prevState: ProfessionalFormState,
  formData: FormData,
): Promise<ProfessionalFormState> {
  const blocked = await receptionistActionError("create-professional");
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  const fields = readFields(formData);

  if (fields.name.length < 2) {
    return { error: "Informe o nome do profissional." };
  }

  const commissionPercent = parseCommissionPercent(formData);
  if (commissionPercent === undefined) {
    return {
      error: "Comissão inválida. Use um número inteiro de 0 a 100.",
    };
  }

  const { tenantIds: selectedTenantIds, userTenants } =
    await readSelectedTenants(formData);
  const tenantIds =
    selectedTenantIds.length > 0 ? selectedTenantIds : [tenant.id];

  const limitError = await checkActiveProfessionalLimit({
    tenant,
    userTenants,
    selectedTenantIds: tenantIds,
    willBeActive: fields.active,
  });
  if (limitError) return { error: limitError };

  const userId = await resolveOwnerUserId(tenant.id, formData, null);
  if (
    userId &&
    (await hasOwnerProfessionalConflict(tenantDb, userId, tenantIds))
  ) {
    return {
      error:
        "Você já está cadastrado como profissional em uma das filiais selecionadas. Edite o cadastro existente em vez de criar outro.",
    };
  }

  let created;
  try {
    [created] = await tenantDb
      .insert(professionals)
      .values({
        tenantId: tenant.id,
        name: fields.name,
        phone: fields.phone,
        active: fields.active,
        commissionPercent,
        userId,
      })
      .returning();
  } catch {
    return {
      error:
        "Não consegui salvar. Você já pode estar cadastrado como profissional nesta filial.",
    };
  }

  await tenantDb.insert(professionalTenants).values(
    tenantIds.map((tenantId) => ({
      professionalId: created.id,
      tenantId,
    })),
  );

  redirect("/dashboard/profissionais");
}

export async function updateProfessionalAction(
  _prevState: ProfessionalFormState,
  formData: FormData,
): Promise<ProfessionalFormState> {
  const blocked = await receptionistActionError("update-professional");
  if (blocked) return { error: blocked };
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  const id = String(formData.get("id") ?? "");

  const existing = await getVisibleProfessional(tenant, id);
  if (!existing) return { error: "Profissional não encontrado." };

  const fields = readFields(formData);
  if (fields.name.length < 2) {
    return { error: "Informe o nome do profissional." };
  }

  const commissionPercent = parseCommissionPercent(formData);
  if (commissionPercent === undefined) {
    return {
      error: "Comissão inválida. Use um número inteiro de 0 a 100.",
    };
  }

  const { tenantIds: selectedTenantIds, userTenants } =
    await readSelectedTenants(formData);
  if (selectedTenantIds.length === 0) {
    return {
      error: "Selecione ao menos uma filial onde o profissional atende.",
    };
  }

  const limitError = await checkActiveProfessionalLimit({
    tenant,
    userTenants,
    selectedTenantIds,
    willBeActive: fields.active,
    professionalId: id,
  });
  if (limitError) return { error: limitError };

  const userId = await resolveOwnerUserId(
    tenant.id,
    formData,
    existing.userId,
  );
  if (
    userId &&
    (await hasOwnerProfessionalConflict(
      tenantDb,
      userId,
      selectedTenantIds,
      id,
    ))
  ) {
    return {
      error:
        "Você já está cadastrado como profissional em uma das filiais selecionadas. Edite o cadastro existente em vez de criar outro.",
    };
  }

  try {
    await tenantDb
      .update(professionals)
      .set({
        name: fields.name,
        phone: fields.phone,
        active: fields.active,
        commissionPercent,
        userId,
        updatedAt: new Date(),
      })
      .where(eq(professionals.id, id));
  } catch {
    return {
      error:
        "Não consegui salvar. Você já pode estar cadastrado como profissional nesta filial.",
    };
  }

  await tenantDb
    .delete(professionalTenants)
    .where(eq(professionalTenants.professionalId, id));
  await tenantDb.insert(professionalTenants).values(
    selectedTenantIds.map((tenantId) => ({
      professionalId: id,
      tenantId,
    })),
  );

  redirect("/dashboard/profissionais");
}

export async function deleteProfessionalAction(formData: FormData) {
  if (await receptionistActionError("delete-professional")) return;
  const tenant = await requireCurrentTenant();
  const tenantDb = getTenantDb(tenant);
  const id = String(formData.get("id") ?? "");

  const existing = await getVisibleProfessional(tenant, id);
  if (!existing) {
    revalidatePath("/dashboard/profissionais");
    return;
  }

  await tenantDb.delete(professionals).where(eq(professionals.id, id));

  revalidatePath("/dashboard/profissionais");
}
