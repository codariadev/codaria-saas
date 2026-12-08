import {
  pgTable,
  text,
  boolean,
  timestamp,
  uuid,
  index,
  integer,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Um tenant é um estabelecimento (barbearia ou salão). O nome do negócio é
 * o mesmo para todas as filiais: cada filial é um tenant próprio, e o
 * vínculo entre o dono e cada filial vive na tabela `memberships`.
 *
 * Decisão (marco 2, 2026-12-07): um dono pode ter várias filiais com o
 * mesmo nome. Por isso o vínculo usuário ↔ tenant não é mais uma coluna
 * em `users`, e sim a tabela `memberships` — ver `docs/multi-tenant.md`.
 */
export const tenants = pgTable("tenants", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  phone: text("phone"),
  address: text("address"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Vínculo entre um usuário e um estabelecimento.
 *
 * - `role`: "owner" (dono — criou a filial ou foi promovido) ou "member"
 *   (funcionário com acesso ao estabelecimento).
 * - Um usuário pode ter vários vínculos (um por filial); um tenant pode
 *   ter vários usuários. O par (user_id, tenant_id) é único.
 */
export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("memberships_user_tenant_unique").on(t.userId, t.tenantId),
    index("memberships_user_id_idx").on(t.userId),
    index("memberships_tenant_id_idx").on(t.tenantId),
  ],
);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  mustChangePassword: boolean("must_change_password").default(true).notNull(),
  name: text("name"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Serviço oferecido por um estabelecimento (ex.: corte, barba, coloração).
 * O preço é guardado em centavos (integer) para evitar erro de ponto
 * flutuante — R$ 49,90 vira 4990.
 */
export const services = pgTable(
  "services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    priceCents: integer("price_cents").notNull().default(0),
    durationMinutes: integer("duration_minutes").notNull().default(60),
    active: boolean("active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("services_tenant_id_idx").on(t.tenantId)],
);

export const professionals = pgTable(
  "professionals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone"),
    active: boolean("active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("professionals_tenant_id_idx").on(t.tenantId)],
);

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("clients_tenant_id_idx").on(t.tenantId)],
);

export type AppointmentStatus = "scheduled" | "completed" | "cancelled";

/**
 * Agendamento. `status` é "scheduled" (agendado), "completed" (concluído)
 * ou "cancelled" (cancelado). A validação de conflito de horário (um
 * profissional não pode ter dois agendamentos no mesmo horário) vive na
 * camada de agendamento — ver marco 3.
 */
export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at").notNull(),
    endsAt: timestamp("ends_at").notNull(),
    status: text("status").notNull().default("scheduled"),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("appointments_tenant_id_idx").on(t.tenantId),
    index("appointments_starts_at_idx").on(t.startsAt),
    index("appointments_client_id_idx").on(t.clientId),
    index("appointments_professional_id_idx").on(t.professionalId),
    index("appointments_service_id_idx").on(t.serviceId),
  ],
);
