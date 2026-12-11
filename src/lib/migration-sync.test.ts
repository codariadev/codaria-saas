import { describe, expect, it } from "vitest";
import {
  MIGRATION_SYNC_SPECS,
  planMigrationSync,
  type MigrationState,
} from "@/lib/migration-sync";

function state(
  tag: string,
  overrides: Partial<MigrationState> = {},
): MigrationState {
  return {
    tag,
    when: Number(tag.slice(0, 4)),
    tracked: true,
    known: true,
    objectsPresent: true,
    missingObjects: [],
    ...overrides,
  };
}

function actions(states: MigrationState[]): string[] {
  return planMigrationSync(states).entries.map((entry) => entry.action);
}

describe("planMigrationSync", () => {
  it("banco novo deixa tudo para o migrador", () => {
    const plan = planMigrationSync([
      state("0000_a", { tracked: false, objectsPresent: false }),
      state("0001_b", { tracked: false, objectsPresent: false }),
      state("0002_c", { tracked: false, objectsPresent: false }),
    ]);
    expect(plan.status).toBe("fresh");
    expect(plan.pendingMigrator).toBe(3);
    expect(plan.registered).toBe(0);
    expect(plan.repaired).toBe(0);
  });

  it("banco em dia não escreve nada", () => {
    const plan = planMigrationSync([state("0000_a"), state("0001_b")]);
    expect(plan.status).toBe("already-tracked");
    expect(actions([state("0000_a"), state("0001_b")])).toEqual([
      "ok",
      "ok",
    ]);
    expect(plan.registered).toBe(0);
    expect(plan.repaired).toBe(0);
    expect(plan.pendingMigrator).toBe(0);
  });

  it("schema via push com objetos presentes registra no diário", () => {
    const plan = planMigrationSync([
      state("0000_a", { tracked: false }),
      state("0001_b", { tracked: false }),
    ]);
    expect(plan.status).toBe("baselined");
    expect(plan.registered).toBe(2);
    expect(plan.repaired).toBe(0);
  });

  it("coluna faltando com diário atrás fica para o migrador aplicar", () => {
    const states = [
      state("0015_a"),
      state("0016_b", { tracked: false, objectsPresent: false }),
      state("0017_c", { tracked: false, objectsPresent: false }),
    ];
    const plan = planMigrationSync(states);
    expect(plan.status).toBe("pending-migrator");
    expect(actions(states)).toEqual([
      "ok",
      "leave-for-migrator",
      "leave-for-migrator",
    ]);
    expect(plan.registered).toBe(0);
  });

  it("coluna faltando com diário falsamente à frente é reparada", () => {
    const states = [
      state("0016_b"),
      state("0017_c", {
        tracked: true,
        objectsPresent: false,
        missingObjects: ["coluna professionals.user_id"],
      }),
    ];
    const plan = planMigrationSync(states);
    expect(plan.status).toBe("repaired");
    expect(actions(states)).toEqual(["ok", "repair"]);
    expect(plan.repaired).toBe(1);
    expect(plan.registered).toBe(0);
  });

  it("faltando no meio com posteriores presentes repara e registra", () => {
    const states = [
      state("0014_a"),
      state("0015_b", { tracked: false, objectsPresent: false }),
      state("0016_c", { tracked: false, objectsPresent: true }),
      state("0017_d", { tracked: false, objectsPresent: false }),
    ];
    const plan = planMigrationSync(states);
    expect(actions(states)).toEqual([
      "ok",
      "repair-register",
      "register",
      "leave-for-migrator",
    ]);
    expect(plan.repaired).toBe(1);
    expect(plan.registered).toBe(2);
    expect(plan.pendingMigrator).toBe(1);
  });

  it("faltando com posterior registrada repara em vez de esperar o migrador", () => {
    const states = [
      state("0015_a", { tracked: false, objectsPresent: false }),
      state("0016_b", { tracked: true, objectsPresent: true }),
    ];
    expect(actions(states)).toEqual(["repair-register", "ok"]);
  });

  it("migration futura desconhecida nunca é registrada por baseline", () => {
    const states = [
      state("0017_a", { tracked: false, objectsPresent: true }),
      state("0018_b", {
        tracked: false,
        known: false,
        objectsPresent: null,
      }),
    ];
    const plan = planMigrationSync(states);
    expect(actions(states)).toEqual(["register", "leave-for-migrator"]);
    expect(plan.pendingMigrator).toBe(1);
  });

  it("não registra migration conhecida depois de uma desconhecida pendente", () => {
    const states = [
      state("0018_a", {
        tracked: false,
        known: false,
        objectsPresent: null,
      }),
      state("0019_b", { tracked: false, objectsPresent: true }),
      state("0020_c", { tracked: false, objectsPresent: false }),
    ];
    expect(actions(states)).toEqual([
      "leave-for-migrator",
      "defer",
      "leave-for-migrator",
    ]);
  });

  it("migration desconhecida já registrada é aceita como está", () => {
    const states = [
      state("0018_a", { tracked: true, known: false, objectsPresent: null }),
    ];
    expect(actions(states)).toEqual(["ok"]);
  });
});

describe("MIGRATION_SYNC_SPECS", () => {
  it("cobre as migrations de 0000 a 0017, sem a 0004", () => {
    const prefixes = MIGRATION_SYNC_SPECS.map((spec) => spec.tag.slice(0, 4));
    expect(prefixes).toEqual([
      "0000",
      "0001",
      "0002",
      "0003",
      "0005",
      "0006",
      "0007",
      "0008",
      "0009",
      "0010",
      "0011",
      "0012",
      "0013",
      "0014",
      "0015",
      "0016",
      "0017",
    ]);
  });

  it("toda migration conhecida tem objetos e reparo idempotente", () => {
    for (const spec of MIGRATION_SYNC_SPECS) {
      expect(spec.objects.length).toBeGreaterThan(0);
      for (const object of spec.objects) {
        expect(object.repair).toContain("IF NOT EXISTS");
      }
    }
  });

  it("a 0017 confere a coluna user_id e o índice único", () => {
    const spec = MIGRATION_SYNC_SPECS.find((item) =>
      item.tag.startsWith("0017"),
    );
    expect(spec?.objects.map((object) => object.key)).toEqual([
      "column:professionals.user_id",
      "index:professionals_tenant_user_unique",
    ]);
  });
});
