"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { loginAction } from "./actions";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const result = await loginAction(email, password);

    if (result.error) {
      setError(result.error);
      setLoading(false);
      return;
    }

    if (result.redirect) {
      router.push(result.redirect);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center font-poppins">
      <Card className="w-[320px] bg-[#111827] text-[#f3f4f6] p-8">
        <CardHeader>
          <CardTitle className="text-center text-2xl leading-8 font-bold">Login</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="mt-6">
            {error && (
              <p className="text-center text-sm text-destructive">{error}</p>
            )}

            <div className="mt-4 text-[14px] leading-7">
              <Label className="block text-[#9ca3af] mb-1" htmlFor="email">E-mail</Label>
              <Input
                className="w-full rounded-md border border-[#374151] bg-[#111827] px-3 py-4 mb-2 text-[#f3f4f6] outline-none shadow-none focus:!border-[#a78bfa] focus-visible:!border-[#a78bfa] focus-visible:!ring-0 focus-visible:!ring-offset-0"
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <Label className="block text-[#9ca3af] mb-1" htmlFor="password">Senha</Label>
              <Input
                className="w-full rounded-md border border-[#374151] bg-[#111827] px-3 py-4 mb-5 text-[#f3f4f6] outline-none shadow-none focus:!border-[#a78bfa] focus-visible:!border-[#a78bfa] focus-visible:!ring-0 focus-visible:!ring-offset-0"
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full bg-[#a78bfa] p-6 text-center text-[#111827] border-none font-semibold hover:bg-white" disabled={loading}>
              {loading ? "Entrando..." : "Entrar"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}