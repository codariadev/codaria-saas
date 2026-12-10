import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ProductForm from "../form";
import { createProductAction } from "../actions";

export default function NewProductPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/estoque"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para estoque
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Novo produto</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Cadastre um produto para controlar a quantidade em estoque.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do produto</CardTitle>
        </CardHeader>
        <CardContent>
          <ProductForm action={createProductAction} submitLabel="Criar produto" />
        </CardContent>
      </Card>
    </div>
  );
}
