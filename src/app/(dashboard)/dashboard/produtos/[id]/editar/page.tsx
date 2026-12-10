import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { products } from "@/db/schema";
import { requireCurrentTenant } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ProductForm from "../../form";
import { updateProductAction } from "../../actions";
import { getTenantDb } from "@/lib/tenant-db";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tenant = await requireCurrentTenant();
  if (!tenant.pdvEnabled) redirect("/dashboard");
  const tenantDb = getTenantDb(tenant);

  const [product] = await tenantDb
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.tenantId, tenant.id)));

  if (!product) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/produtos"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Voltar para produtos
        </Link>
        <h2 className="mt-2 text-2xl font-semibold">Editar produto</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Alterando {product.name}.
        </p>
      </div>

      <Card className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardHeader>
          <CardTitle>Dados do produto</CardTitle>
        </CardHeader>
        <CardContent>
          <ProductForm
            initial={product}
            action={updateProductAction}
            submitLabel="Salvar alterações"
          />
        </CardContent>
      </Card>
    </div>
  );
}
