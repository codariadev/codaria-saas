import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ServiceForm from "../form";
import { createServiceAction } from "../actions";

export default function NewServicePage() {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/servicos"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para serviços
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Novo serviço</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Cadastre um serviço oferecido por este estabelecimento.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do serviço</CardTitle>
        </CardHeader>
        <CardContent>
          <ServiceForm action={createServiceAction} submitLabel="Criar serviço" />
        </CardContent>
      </Card>
    </div>
  );
}
