import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Skeleton className="h-8 w-32" />
          <Skeleton className="mt-2 h-4 w-64 max-w-full" />
        </div>
        <Skeleton className="h-9 w-32 shrink-0 rounded-xl" />
      </div>

      <Card className="overflow-hidden border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-white/10 text-left text-xs uppercase tracking-wide text-gray-400">
                <TableHead>
                  <Skeleton className="h-4 w-16" />
                </TableHead>
                <TableHead className="hidden sm:table-cell">
                  <Skeleton className="h-4 w-20" />
                </TableHead>
                <TableHead className="hidden sm:table-cell">
                  <Skeleton className="h-4 w-14" />
                </TableHead>
                <TableHead className="hidden sm:table-cell">
                  <Skeleton className="h-4 w-18" />
                </TableHead>
                <TableHead>
                  <Skeleton className="h-4 w-14" />
                </TableHead>
                <TableHead className="text-right">
                  <Skeleton className="ml-auto h-4 w-12" />
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[0, 1, 2, 3].map((i) => (
                <TableRow
                  key={i}
                  className="border-b border-white/10 last:border-0"
                >
                  <TableCell>
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="mt-2 h-3 w-40" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Skeleton className="h-4 w-20" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Skeleton className="h-4 w-16" />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Skeleton className="h-4 w-16" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Skeleton className="h-7 w-14 rounded-md" />
                      <Skeleton className="h-7 w-14 rounded-md" />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
