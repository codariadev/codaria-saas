import {
  pgTable,
  text,
  boolean,
  timestamp,
  uuid,
  index,
} from "drizzle-orm/pg-core";

/**
 * Um tenant é um estabelecimento (barbearia ou salão). Todos os dados de
 * negócio (agendamentos, clientes, serviços...) pertencem a um tenant, e
 * cada usuário pertence a um tenant — por enquanto, um só.
 *
 * Por que não uma tabela de vínculos (memberships) já de início? Porque
 * hoje cada usuário trabalha em um único estabelecimento. Quando surgir o
 * caso de um usuário em vários estabelecimentos, a migração é trocar a
 * coluna `users.tenant_id` por uma tabela `memberships(user_id, tenant_id)`.
 */
export const tenants = pgTable("tenants", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    mustChangePassword: boolean("must_change_password").default(true).notNull(),
    name: text("name"),
    // Nulo de propósito: usuários criados antes do multi-tenant ainda não
    // têm estabelecimento. O fluxo de cadastro de estabelecimento (próximo
    // marco) passa a exigir o vínculo.
    tenantId: uuid("tenant_id").references(() => tenants.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("users_tenant_id_idx").on(t.tenantId)],
);
