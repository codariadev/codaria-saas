import Link from "next/link";
import { cn } from "@/lib/utils";

export default function PaginationControls({
  basePath,
  params = {},
  page,
  totalPages,
}: {
  basePath: string;
  params?: Record<string, string | undefined>;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;

  function hrefFor(targetPage: number): string {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) search.set(key, value);
    }
    if (targetPage > 1) search.set("page", String(targetPage));
    const query = search.toString();
    return query ? `${basePath}?${query}` : basePath;
  }

  const buttonClass =
    "inline-flex h-9 items-center rounded-xl border border-white/10 bg-surface px-4 text-sm font-medium text-gray-300 hover:bg-white/10 hover:text-surface hover:border-surface";
  const disabledClass =
    "inline-flex h-9 items-center rounded-xl border border-white/5 bg-white/[0.02] px-4 text-sm font-medium text-gray-600";

  return (
    <div className="flex items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={buttonClass}>
          ← Anterior
        </Link>
      ) : (
        <span className={cn(disabledClass)} aria-disabled="true">
          ← Anterior
        </span>
      )}
      <p className="text-sm text-muted-foreground">
        Página {page} de {totalPages}
      </p>
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} className={buttonClass}>
          Próxima →
        </Link>
      ) : (
        <span className={cn(disabledClass)} aria-disabled="true">
          Próxima →
        </span>
      )}
    </div>
  );
}
