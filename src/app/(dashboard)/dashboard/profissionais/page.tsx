import Link from "next/link";
import { requireCurrentTenant } from "@/lib/auth";
import { listVisibleProfessionals } from "@/lib/professionals";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import DeleteButton from "@/components/delete-button";
import { deleteProfessionalAction } from "./actions";

export default async function ProfessionalsPage() {
  const tenant = await requireCurrentTenant();
  const rows = await listVisibleProfessionals(tenant);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Profissionais</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {rows.length === 0
              ? "Nenhum profissional cadastrado ainda."
              : `${rows.length} ${rows.length === 1 ? "profissional" : "profissionais"} em ${tenant.name} — ${tenant.branchLabel}.`}
          </p>
        </div>
        <Link
          href="/dashboard/profissionais/novo"
          className="inline-flex h-9 shrink-0 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
        >
          Novo profissional
        </Link>
      </div>

      <Card className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <p className="font-medium">Nenhum profissional por aqui ainda</p>
              <p className="mt-1 text-sm text-gray-400">
                Cadastre quem atende neste estabelecimento.
              </p>
              <Link
                href="/dashboard/profissionais/novo"
                className="mt-4 inline-flex h-9 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand/90"
              >
                Cadastrar primeiro profissional
              </Link>
            </div>
          ) : (
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
                  <TableHead className="px-4 py-3 font-medium">Nome</TableHead>
                  <TableHead className="hidden px-4 py-3 font-medium sm:table-cell">
                    Telefone
                  </TableHead>
                  <TableHead className="px-4 py-3 font-medium">Status</TableHead>
                  <TableHead className="px-4 py-3 text-right font-medium">
                    Ações
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((professional) => (
                  <TableRow
                    key={professional.id}
                    className="border-b border-white/10 last:border-0"
                  >
                    <TableCell className="px-4 py-3">
                      <p className="flex items-center gap-2 font-medium text-white">
                        {professional.name}
                        {professional.userId && (
                          <span className="rounded-full bg-brand/15 px-2 py-0.5 text-xs font-medium text-brand">
                            Dono
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-400 sm:hidden">
                        {professional.phone ?? "Sem telefone"}
                      </p>
                    </TableCell>
                    <TableCell className="hidden px-4 py-3 text-gray-300 sm:table-cell">
                      {professional.phone ?? "—"}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <span
                        className={
                          professional.active
                            ? "rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300"
                            : "rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-gray-400"
                        }
                      >
                        {professional.active ? "Ativo" : "Inativo"}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/dashboard/profissionais/${professional.id}/editar`}
                          className="rounded-md px-2 py-1.5 text-sm text-gray-300 hover:bg-white/5 hover:text-white"
                        >
                          Editar
                        </Link>
                        <DeleteButton
                          id={professional.id}
                          label="o profissional"
                          action={deleteProfessionalAction}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
