import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

async function main() {
  const [email] = process.argv.slice(2);

  if (!email) {
    console.error("Uso: pnpm make-admin <email>");
    process.exit(1);
  }

  const [user] = await db
    .update(users)
    .set({ isAdmin: true })
    .where(eq(users.email, email.toLowerCase()))
    .returning();

  if (!user) {
    console.error("Usuário não encontrado:", email);
    process.exit(1);
  }

  console.log("Admin ativado:", user.id, user.email);
  process.exit(0);
}

main();
