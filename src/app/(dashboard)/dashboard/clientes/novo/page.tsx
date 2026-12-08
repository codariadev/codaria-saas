import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ClientForm from "../form";
import { createClientAction } from "../actions";

export default function NewClientPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/clientes"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para clientes
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Novo cliente</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Cadastre um cliente deste estabelecimento.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do cliente</CardTitle>
        </CardHeader>
        <CardContent>
          <ClientForm action={createClientAction} submitLabel="Criar cliente" />
        </CardContent>
      </Card>
    </div>
  );
}
