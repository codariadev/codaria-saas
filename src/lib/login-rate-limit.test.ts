import { describe, expect, it } from "vitest";
import {
  LOGIN_LOCK_MINUTES,
  MAX_LOGIN_ATTEMPTS,
  isLoginLocked,
  lockoutMessage,
} from "@/lib/login-rate-limit";

function fakeUser(lockedUntil: Date | null) {
  return { id: "user-1", failedLoginAttempts: 0, lockedUntil };
}

describe("login rate limit", () => {
  it("usa 5 tentativas e 15 minutos de bloqueio", () => {
    expect(MAX_LOGIN_ATTEMPTS).toBe(5);
    expect(LOGIN_LOCK_MINUTES).toBe(15);
  });

  it("não está bloqueado sem lockedUntil", () => {
    expect(isLoginLocked(fakeUser(null))).toBe(false);
  });

  it("não está bloqueado quando o bloqueio já expirou", () => {
    expect(
      isLoginLocked(fakeUser(new Date(Date.now() - 60000))),
    ).toBe(false);
  });

  it("está bloqueado quando o bloqueio está no futuro", () => {
    expect(
      isLoginLocked(fakeUser(new Date(Date.now() + 15 * 60000))),
    ).toBe(true);
  });

  it("mensagem de bloqueio com 15 minutos", () => {
    expect(lockoutMessage(new Date(Date.now() + 15 * 60000))).toBe(
      "Muitas tentativas de login. Tente novamente em 15 minutos.",
    );
  });

  it("mensagem usa singular para 1 minuto", () => {
    expect(lockoutMessage(new Date(Date.now() + 60000))).toBe(
      "Muitas tentativas de login. Tente novamente em 1 minuto.",
    );
  });

  it("mensagem nunca mostra menos de 1 minuto", () => {
    expect(lockoutMessage(new Date(Date.now() - 60000))).toBe(
      "Muitas tentativas de login. Tente novamente em 1 minuto.",
    );
  });
});
