import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function Home() {
  const user = await getCurrentUser();

  if (user?.mustChangePassword) {
    redirect("/change-password");
  }

    if (user?.isAdmin) {
    redirect("/admin");
  }

  if (user) {
    redirect("/dashboard");
  }

  redirect("/login");
}