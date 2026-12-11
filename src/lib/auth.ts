import { cache } from "react";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { memberships, tenants, users } from "@/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  PENDING_EMAIL_COOKIE,
  RECEPTIONIST_COOKIE,
  SESSION_COOKIE,
  decodePendingEmailToken,
  decodeReceptionistToken,
  decodeSessionToken,
  encodePendingEmailToken,
  encodeReceptionistToken,
  encodeSessionToken,
  pendingEmailCookieOptions,
  receptionistCookieOptions,
  sessionCookieOptions,
} from "@/lib/session";
import {
  RECEPTIONIST_BLOCKED_MESSAGE,
  isReceptionistActionAllowed,
  type ReceptionistAction,
} from "@/lib/receptionist";

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function getUserByEmail(email: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase()));
  return user ?? null;
}

export async function getUserById(id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  return user ?? null;
}

export async function createUser(email: string, password: string, name?: string) {
  const passwordHash = await hashPassword(password);
  const [user] = await db
    .insert(users)
    .values({
      email: email.toLowerCase(),
      passwordHash,
      name,
      mustChangePassword: true,
    })
    .returning();
  return user;
}

export async function createSession(
  userId: string,
  tenantId: string | null = null,
) {
  const cookieStore = await cookies();
  cookieStore.set(
    SESSION_COOKIE,
    encodeSessionToken(userId, tenantId),
    sessionCookieOptions,
  );
  cookieStore.set(RECEPTIONIST_COOKIE, "", {
    ...receptionistCookieOptions,
    maxAge: 0,
  });
}

export async function getSessionPayload() {
  const cookieStore = await cookies();
  return decodeSessionToken(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function getSession() {
  const payload = await getSessionPayload();
  return payload?.userId ?? null;
}

export const getCurrentUser = cache(async () => {
  const userId = await getSession();
  if (!userId) return null;
  return getUserById(userId);
});

export type UserTenant = {
  tenant: typeof tenants.$inferSelect;
  role: string;
  joinedAt: Date;
};

/**
 * Todos os estabelecimentos (filiais) que o usuário pode acessar, com o
 * papel dele em cada um, em ordem de vínculo (o mais antigo primeiro).
 */
export const getUserTenants = cache(
  async (userId: string): Promise<UserTenant[]> => {
    const rows = await db
      .select({
        tenant: tenants,
        role: memberships.role,
        joinedAt: memberships.createdAt,
      })
      .from(memberships)
      .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
      .where(eq(memberships.userId, userId))
      .orderBy(asc(memberships.createdAt));
    return rows;
  },
);

/**
 * O estabelecimento atual do usuário — o tenant selecionado na sessão.
 *
 * A sessão guarda só uma preferência (o tenant selecionado). A verdade
 * está nos vínculos: se o tenant da sessão não for mais um vínculo do
 * usuário (ex.: sessão antiga, vínculo removido), resolve o primeiro
 * vínculo. Se não há vínculo nenhum, retorna null e o layout do dashboard
 * manda o usuário para o onboarding.
 */
export const getCurrentTenant = cache(async () => {
  const user = await getCurrentUser();
  if (!user) return null;

  const userTenants = await getUserTenants(user.id);
  if (userTenants.length === 0) return null;

  const payload = await getSessionPayload();
  const current = payload?.tenantId
    ? userTenants.find((t) => t.tenant.id === payload.tenantId)
    : undefined;
  return (current ?? userTenants[0]).tenant;
});

/**
 * O estabelecimento atual, ou redireciona para o onboarding quando o
 * usuário não tem nenhum vínculo. Atalho usado pelas páginas e actions
 * de CRUD — nada de negócio funciona sem tenant.
 */
export async function requireCurrentTenant() {
  const tenant = await getCurrentTenant();
  if (!tenant) redirect("/onboarding");
  return tenant;
}

/**
 * O papel do usuário no estabelecimento atual ("owner" ou "member").
 */
export const getActualCurrentTenantRole = cache(
  async (): Promise<string | null> => {
    const user = await getCurrentUser();
    const tenant = await getCurrentTenant();
    if (!user || !tenant) return null;

    const [row] = await db
      .select({ role: memberships.role })
      .from(memberships)
      .where(
        and(
          eq(memberships.userId, user.id),
          eq(memberships.tenantId, tenant.id),
        ),
      );
    return row?.role ?? null;
  },
);

export const isReceptionistModeActive = cache(
  async (): Promise<boolean> => {
    const user = await getCurrentUser();
    const tenant = await getCurrentTenant();
    if (!user || !tenant || user.isAdmin || user.mustChangePassword) {
      return false;
    }

    const cookieStore = await cookies();
    const payload = decodeReceptionistToken(
      cookieStore.get(RECEPTIONIST_COOKIE)?.value,
    );
    if (!payload) return false;
    if (payload.userId !== user.id || payload.tenantId !== tenant.id) {
      return false;
    }

    return (await getActualCurrentTenantRole()) === "owner";
  },
);

export async function receptionistActionError(
  action: ReceptionistAction,
): Promise<string | null> {
  if (isReceptionistActionAllowed(action)) return null;
  return (await isReceptionistModeActive())
    ? RECEPTIONIST_BLOCKED_MESSAGE
    : null;
}

export async function startReceptionistMode(
  userId: string,
  tenantId: string,
) {
  const cookieStore = await cookies();
  cookieStore.set(
    RECEPTIONIST_COOKIE,
    encodeReceptionistToken(userId, tenantId),
    receptionistCookieOptions,
  );
}

export async function clearReceptionistMode() {
  const cookieStore = await cookies();
  cookieStore.set(RECEPTIONIST_COOKIE, "", {
    ...receptionistCookieOptions,
    maxAge: 0,
  });
}

export const getCurrentTenantRole = cache(
  async (): Promise<string | null> => {
    const role = await getActualCurrentTenantRole();
    if (role !== "owner") return role;
    return (await isReceptionistModeActive()) ? "member" : role;
  },
);


export async function switchTenant(tenantId: string): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) return false;

  const userTenants = await getUserTenants(user.id);
  const target = userTenants.find((t) => t.tenant.id === tenantId);
  if (!target) return false;

  await createSession(user.id, target.tenant.id);
  return true;
}

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
  cookieStore.set(RECEPTIONIST_COOKIE, "", {
    ...receptionistCookieOptions,
    maxAge: 0,
  });
}

export async function setPendingEmail(email: string) {
  const cookieStore = await cookies();
  cookieStore.set(
    PENDING_EMAIL_COOKIE,
    encodePendingEmailToken(email),
    pendingEmailCookieOptions,
  );
}

export async function getPendingEmail() {
  const cookieStore = await cookies();
  return decodePendingEmailToken(cookieStore.get(PENDING_EMAIL_COOKIE)?.value);
}

export async function clearPendingEmail() {
  const cookieStore = await cookies();
  cookieStore.set(PENDING_EMAIL_COOKIE, "", {
    ...pendingEmailCookieOptions,
    maxAge: 0,
  });
}
