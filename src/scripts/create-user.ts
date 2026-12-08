import { createUser } from "@/lib/auth";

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
