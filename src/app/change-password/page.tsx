import { redirect } from "next/navigation";
import { getCurrentUser, getPendingEmail } from "@/lib/auth";
import ChangePasswordForm from "./form";

export default async function ChangePasswordPage() {
  const pendingEmail = await getPendingEmail();
  const user = await getCurrentUser();

  if (pendingEmail) {
    return <ChangePasswordForm email={pendingEmail} />;
  }

  if (user?.mustChangePassword) {
    return <ChangePasswordForm email={user.email} />;
  }

  if (user) {
    redirect("/dashboard");
  }

  redirect("/login");
}