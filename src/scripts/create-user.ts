import { createUser } from "@/lib/auth";

/**
 * Cria um usuário no banco. As credenciais vêm dos argumentos da linha de
 * comando — nunca deixe e-mail/senha fixos no código.
 *
 * Uso:
 *   pnpm create-user <email> <senha> [nome]
 *
 * O usuário nasce sem estabelecimento: depois do primeiro login, o
 * onboarding pede para criar a primeira filial.
 */
async function main() {
  const [email, password, name] = process.argv.slice(2);

  if (!email || !password) {
    console.error("Uso: pnpm create-user <email> <senha> [nome]");
    process.exit(1);
  }

  const user = await createUser(email, password, name);
  console.log("Usuário criado:", user.id, user.email);
  process.exit(0);
}

main();
