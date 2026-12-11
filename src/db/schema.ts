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
import { sql } from "drizzle-orm";


export const tenants = pgTable("tenants", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  branchLabel: text("branch_label").notNull().default("Matriz"),
  slug: text("slug").notNull().unique(),
  phone: text("phone"),
  address: text("address"),
  dbMode: text("db_mode").notNull().default("shared"),
  dbUrlEncrypted: text("db_url_encrypted"),
  financeEnabled: boolean("finance_enabled").default(true).notNull(),
  pdvEnabled: boolean("pdv_enabled").default(false).notNull(),
  schedulingEnabled: boolean("scheduling_enabled").default(true).notNull(),
  commissionEnabled: boolean("commission_enabled").default(true).notNull(),
  commissionMode: text("commission_mode").notNull().default("single"),
  plan: text("plan").notNull().default("essencial"),
  whatsappEnabled: boolean("whatsapp_enabled").default(false).notNull(),
  billingMethod: text("billing_method").notNull().default("manual"),
  mercadoPagoPreapprovalId: text("mercado_pago_preapproval_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});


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
  isAdmin: boolean("is_admin").default(false).notNull(),
  failedLoginAttempts: integer("failed_login_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  name: text("name"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});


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
    commissionPercent: integer("commission_percent"),
    active: boolean("active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("services_tenant_id_idx").on(t.tenantId)],
);

export const professionalTenants = pgTable(
  "professional_tenants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    professionalId: uuid("professional_id").notNull().references(() => professionals.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("professional_tenants_unique").on(t.professionalId, t.tenantId),
    index("professional_tenants_professional_id_idx").on(t.professionalId),
    index("professional_tenants_tenant_id_idx").on(t.tenantId),
  ],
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
    commissionPercent: integer("commission_percent"),
    userId: uuid("user_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("professionals_tenant_id_idx").on(t.tenantId),
    uniqueIndex("professionals_tenant_user_unique")
      .on(t.tenantId, t.userId)
      .where(sql`user_id IS NOT NULL`),
  ],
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

export const products = pgTable(
  "products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    quantity: integer("quantity").notNull().default(0),
    costCents: integer("cost_cents").notNull().default(0),
    priceCents: integer("price_cents").notNull().default(0),
    minQuantity: integer("min_quantity").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("products_tenant_id_idx").on(t.tenantId)],
);

export type AppointmentStatus = "scheduled" | "completed" | "cancelled";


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

export type TransactionType = "income" | "expense";

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    amountCents: integer("amount_cents").notNull(),
    description: text("description").notNull(),
    category: text("category"),
    date: timestamp("date").notNull().defaultNow(),
    appointmentId: uuid("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
    professionalId: uuid("professional_id").references(() => professionals.id, { onDelete: "set null" }),
    commissionPercent: integer("commission_percent"),
    commissionCents: integer("commission_cents"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("transactions_appointment_id_unique").on(t.appointmentId)],
)

export const billingPayments = pgTable(
  "billing_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    amountCents: integer("amount_cents").notNull(),
    method: text("method").notNull(),
    status: text("status").notNull().default("pending"),
    mercadoPagoId: text("mercado_pago_id"),
    dueDate: timestamp("due_date").notNull(),
    paidAt: timestamp("paid_at"),
    description: text("description").notNull(),
    lateFeeWaived: boolean("late_fee_waived").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("billing_payments_tenant_id_idx").on(t.tenantId),
    index("billing_payments_status_idx").on(t.status),
    uniqueIndex("billing_payments_monthly_cycle_unique")
      .on(t.tenantId, t.kind, t.dueDate)
      .where(sql`kind = 'monthly'`),
  ],
);
