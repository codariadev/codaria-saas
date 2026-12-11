import { describe, expect, it } from "vitest";
import { countTeamMembers } from "@/lib/professionals";

describe("countTeamMembers", () => {
  it("não conta o dono duas vezes", () => {
    expect(
      countTeamMembers(1, [{ userId: "dono" }, { userId: null }]),
    ).toBe(2);
  });

  it("sem profissional-dono, soma usuários e profissionais", () => {
    expect(
      countTeamMembers(2, [{ userId: null }, { userId: null }]),
    ).toBe(4);
  });

  it("só o dono cadastrado como profissional conta uma vez", () => {
    expect(countTeamMembers(1, [{ userId: "dono" }])).toBe(1);
  });

  it("sem profissionais, conta só os usuários com acesso", () => {
    expect(countTeamMembers(3, [])).toBe(3);
  });
});
