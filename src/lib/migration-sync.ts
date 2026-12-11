export type MigrationObjectSpec = {
  key: string;
  label: string;
  repair: string;
};

export type MigrationSyncSpec = {
  tag: string;
  objects: MigrationObjectSpec[];
};

function table(name: string, repair: string): MigrationObjectSpec {
  return { key: `table:${name}`, label: `tabela ${name}`, repair };
}

function column(
  tableName: string,
  columnName: string,
  repair: string,
): MigrationObjectSpec {
  return {
    key: `column:${tableName}.${columnName}`,
    label: `coluna ${tableName}.${columnName}`,
    repair,
  };
}

function index(name: string, repair: string): MigrationObjectSpec {
  return { key: `index:${name}`, label: `índice ${name}`, repair };
}

export const MIGRATION_SYNC_SPECS: MigrationSyncSpec[] = [
  {
    tag: "0000_panoramic_green_goblin",
    objects: [
      table(
        "users",
        `CREATE TABLE IF NOT EXISTS "users" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "email" text NOT NULL, "password_hash" text NOT NULL, "must_change_password" boolean DEFAULT true NOT NULL, "name" text, "created_at" timestamp DEFAULT now() NOT NULL, CONSTRAINT "users_email_unique" UNIQUE("email"))`,
      ),
    ],
  },
  {
    tag: "0001_superb_texas_twister",
    objects: [
      table(
        "tenants",
        `CREATE TABLE IF NOT EXISTS "tenants" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "name" text NOT NULL, "slug" text NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL, CONSTRAINT "tenants_slug_unique" UNIQUE("slug"))`,
      ),
    ],
  },
  {
    tag: "0002_far_wallflower",
    objects: [
      table(
        "appointments",
        `CREATE TABLE IF NOT EXISTS "appointments" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "tenant_id" uuid NOT NULL, "client_id" uuid NOT NULL, "professional_id" uuid NOT NULL, "service_id" uuid NOT NULL, "starts_at" timestamp NOT NULL, "ends_at" timestamp NOT NULL, "status" text DEFAULT 'scheduled' NOT NULL, "notes" text, "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL)`,
      ),
      table(
        "clients",
        `CREATE TABLE IF NOT EXISTS "clients" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "tenant_id" uuid NOT NULL, "name" text NOT NULL, "phone" text, "email" text, "notes" text, "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL)`,
      ),
      table(
        "memberships",
        `CREATE TABLE IF NOT EXISTS "memberships" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "user_id" uuid NOT NULL, "tenant_id" uuid NOT NULL, "role" text DEFAULT 'member' NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL)`,
      ),
      table(
        "professionals",
        `CREATE TABLE IF NOT EXISTS "professionals" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "tenant_id" uuid NOT NULL, "name" text NOT NULL, "phone" text, "active" boolean DEFAULT true NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL)`,
      ),
      table(
        "services",
        `CREATE TABLE IF NOT EXISTS "services" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "tenant_id" uuid NOT NULL, "name" text NOT NULL, "description" text, "price_cents" integer DEFAULT 0 NOT NULL, "duration_minutes" integer DEFAULT 60 NOT NULL, "active" boolean DEFAULT true NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL)`,
      ),
      column(
        "tenants",
        "phone",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "phone" text`,
      ),
      column(
        "tenants",
        "address",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "address" text`,
      ),
      index(
        "memberships_user_tenant_unique",
        `CREATE UNIQUE INDEX IF NOT EXISTS "memberships_user_tenant_unique" ON "memberships" USING btree ("user_id","tenant_id")`,
      ),
    ],
  },
  {
    tag: "0003_sharp_prowler",
    objects: [
      table(
        "professional_tenants",
        `CREATE TABLE IF NOT EXISTS "professional_tenants" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "professional_id" uuid NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL)`,
      ),
      column(
        "tenants",
        "branch_label",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "branch_label" text DEFAULT 'Matriz' NOT NULL`,
      ),
    ],
  },
  {
    tag: "0005_yummy_mentallo",
    objects: [
      column(
        "professional_tenants",
        "tenant_id",
        `ALTER TABLE "professional_tenants" ADD COLUMN IF NOT EXISTS "tenant_id" uuid NOT NULL`,
      ),
      index(
        "professional_tenants_unique",
        `CREATE UNIQUE INDEX IF NOT EXISTS "professional_tenants_unique" ON "professional_tenants" USING btree ("professional_id","tenant_id")`,
      ),
    ],
  },
  {
    tag: "0006_bizarre_blockbuster",
    objects: [
      column(
        "tenants",
        "db_mode",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "db_mode" text DEFAULT 'shared' NOT NULL`,
      ),
      column(
        "tenants",
        "db_url_encrypted",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "db_url_encrypted" text`,
      ),
      column(
        "users",
        "is_admin",
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_admin" boolean DEFAULT false NOT NULL`,
      ),
    ],
  },
  {
    tag: "0007_low_frank_castle",
    objects: [
      column(
        "users",
        "failed_login_attempts",
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "failed_login_attempts" integer DEFAULT 0 NOT NULL`,
      ),
      column(
        "users",
        "locked_until",
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "locked_until" timestamp`,
      ),
    ],
  },
  {
    tag: "0008_faulty_deathstrike",
    objects: [
      table(
        "transactions",
        `CREATE TABLE IF NOT EXISTS "transactions" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "tenant_id" uuid NOT NULL, "type" text NOT NULL, "amount_cents" integer NOT NULL, "description" text NOT NULL, "category" text, "date" timestamp DEFAULT now() NOT NULL, "appointment_id" uuid, "professional_id" uuid, "commission_percent" integer, "commission_cents" integer)`,
      ),
      column(
        "professionals",
        "commission_percent",
        `ALTER TABLE "professionals" ADD COLUMN IF NOT EXISTS "commission_percent" integer`,
      ),
      column(
        "services",
        "commission_percent",
        `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "commission_percent" integer`,
      ),
    ],
  },
  {
    tag: "0009_careless_bloodscream",
    objects: [
      column(
        "tenants",
        "finance_enabled",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "finance_enabled" boolean DEFAULT true NOT NULL`,
      ),
      column(
        "tenants",
        "commission_enabled",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "commission_enabled" boolean DEFAULT true NOT NULL`,
      ),
      column(
        "transactions",
        "created_at",
        `ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "created_at" timestamp DEFAULT now() NOT NULL`,
      ),
      column(
        "transactions",
        "updated_at",
        `ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "updated_at" timestamp DEFAULT now() NOT NULL`,
      ),
    ],
  },
  {
    tag: "0010_public_exodus",
    objects: [
      column(
        "tenants",
        "commission_mode",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "commission_mode" text DEFAULT 'single' NOT NULL`,
      ),
    ],
  },
  {
    tag: "0011_romantic_sunspot",
    objects: [
      table(
        "products",
        `CREATE TABLE IF NOT EXISTS "products" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "tenant_id" uuid NOT NULL, "name" text NOT NULL, "quantity" integer DEFAULT 0 NOT NULL, "cost_cents" integer DEFAULT 0 NOT NULL, "price_cents" integer DEFAULT 0 NOT NULL, "min_quantity" integer DEFAULT 0 NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL)`,
      ),
    ],
  },
  {
    tag: "0012_wealthy_grey_gargoyle",
    objects: [
      index(
        "transactions_appointment_id_unique",
        `CREATE UNIQUE INDEX IF NOT EXISTS "transactions_appointment_id_unique" ON "transactions" USING btree ("appointment_id")`,
      ),
    ],
  },
  {
    tag: "0013_legal_ghost_rider",
    objects: [
      column(
        "tenants",
        "pdv_enabled",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "pdv_enabled" boolean DEFAULT false NOT NULL`,
      ),
    ],
  },
  {
    tag: "0014_glossy_plazm",
    objects: [
      table(
        "billing_payments",
        `CREATE TABLE IF NOT EXISTS "billing_payments" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "tenant_id" uuid NOT NULL, "kind" text NOT NULL, "amount_cents" integer NOT NULL, "method" text NOT NULL, "status" text DEFAULT 'pending' NOT NULL, "mercado_pago_id" text, "due_date" timestamp NOT NULL, "paid_at" timestamp, "description" text NOT NULL, "created_at" timestamp DEFAULT now() NOT NULL, "updated_at" timestamp DEFAULT now() NOT NULL)`,
      ),
      column(
        "tenants",
        "plan",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "plan" text DEFAULT 'essencial' NOT NULL`,
      ),
      column(
        "tenants",
        "whatsapp_enabled",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "whatsapp_enabled" boolean DEFAULT false NOT NULL`,
      ),
      column(
        "tenants",
        "billing_method",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "billing_method" text DEFAULT 'manual' NOT NULL`,
      ),
      column(
        "tenants",
        "mercado_pago_preapproval_id",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "mercado_pago_preapproval_id" text`,
      ),
      index(
        "billing_payments_monthly_cycle_unique",
        `CREATE UNIQUE INDEX IF NOT EXISTS "billing_payments_monthly_cycle_unique" ON "billing_payments" USING btree ("tenant_id","kind","due_date") WHERE kind = 'monthly'`,
      ),
    ],
  },
  {
    tag: "0015_scheduling_enabled",
    objects: [
      column(
        "tenants",
        "scheduling_enabled",
        `ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "scheduling_enabled" boolean DEFAULT true NOT NULL`,
      ),
    ],
  },
  {
    tag: "0016_cultured_hairball",
    objects: [
      column(
        "billing_payments",
        "late_fee_waived",
        `ALTER TABLE "billing_payments" ADD COLUMN IF NOT EXISTS "late_fee_waived" boolean DEFAULT false NOT NULL`,
      ),
    ],
  },
  {
    tag: "0017_slow_sleepwalker",
    objects: [
      column(
        "professionals",
        "user_id",
        `ALTER TABLE "professionals" ADD COLUMN IF NOT EXISTS "user_id" uuid`,
      ),
      index(
        "professionals_tenant_user_unique",
        `CREATE UNIQUE INDEX IF NOT EXISTS "professionals_tenant_user_unique" ON "professionals" USING btree ("tenant_id","user_id") WHERE user_id IS NOT NULL`,
      ),
    ],
  },
];

export const MIGRATION_SYNC_SPEC_BY_TAG = new Map(
  MIGRATION_SYNC_SPECS.map((spec) => [spec.tag, spec]),
);

export type MigrationState = {
  tag: string;
  when: number;
  tracked: boolean;
  known: boolean;
  objectsPresent: boolean | null;
  missingObjects: string[];
};

export type MigrationAction =
  | "ok"
  | "register"
  | "repair"
  | "repair-register"
  | "leave-for-migrator"
  | "defer";

export type MigrationPlanEntry = MigrationState & { action: MigrationAction };

export type MigrationSyncStatus =
  | "fresh"
  | "already-tracked"
  | "baselined"
  | "repaired"
  | "pending-migrator";

export type MigrationSyncPlan = {
  status: MigrationSyncStatus;
  entries: MigrationPlanEntry[];
  registered: number;
  repaired: number;
  pendingMigrator: number;
  total: number;
};

export function planMigrationSync(states: MigrationState[]): MigrationSyncPlan {
  const total = states.length;
  const knownStates = states.filter((state) => state.known);
  const fresh =
    states.every((state) => !state.tracked) &&
    knownStates.length > 0 &&
    knownStates.every((state) => state.objectsPresent === false);

  if (fresh) {
    return {
      status: "fresh",
      entries: states.map((state) => ({
        ...state,
        action: "leave-for-migrator" as const,
      })),
      registered: 0,
      repaired: 0,
      pendingMigrator: total,
      total,
    };
  }

  const firstUnknownUntracked = states.findIndex(
    (state) => !state.known && !state.tracked,
  );

  const migratorTailStart = states.findIndex((state, index) => {
    if (state.tracked || state.objectsPresent !== false) return false;
    return states
      .slice(index)
      .every(
        (later) =>
          !later.tracked &&
          (!later.known || later.objectsPresent === false),
      );
  });

  const entries: MigrationPlanEntry[] = states.map((state, index) => {
    let action: MigrationAction;
    if (!state.known) {
      action = state.tracked ? "ok" : "leave-for-migrator";
    } else if (state.objectsPresent) {
      if (state.tracked) {
        action = "ok";
      } else if (
        firstUnknownUntracked >= 0 &&
        index > firstUnknownUntracked
      ) {
        action = "defer";
      } else {
        action = "register";
      }
    } else if (state.tracked) {
      action = "repair";
    } else if (
      (migratorTailStart >= 0 && index >= migratorTailStart) ||
      (firstUnknownUntracked >= 0 && index > firstUnknownUntracked)
    ) {
      action = "leave-for-migrator";
    } else {
      action = "repair-register";
    }
    return { ...state, action };
  });

  const registered = entries.filter(
    (entry) => entry.action === "register" || entry.action === "repair-register",
  ).length;
  const repaired = entries.filter(
    (entry) => entry.action === "repair" || entry.action === "repair-register",
  ).length;
  const pendingMigrator = entries.filter(
    (entry) => entry.action === "leave-for-migrator",
  ).length;

  const status: MigrationSyncStatus =
    repaired > 0
      ? "repaired"
      : registered > 0
        ? "baselined"
        : pendingMigrator > 0
          ? "pending-migrator"
          : "already-tracked";

  return { status, entries, registered, repaired, pendingMigrator, total };
}
