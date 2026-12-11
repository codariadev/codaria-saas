import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-36" />
        <Skeleton className="mt-2 h-4 w-80 max-w-full" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1].map((i) => (
          <Card
            key={i}
            className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20"
          >
            <CardHeader>
              <Skeleton className="h-4 w-28" />
            </CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-8 w-36" />
              <Skeleton className="h-4 w-56 max-w-full" />
              <Skeleton className="h-4 w-48 max-w-full" />
              <Skeleton className="h-9 w-44 rounded-xl" />
            </CardContent>
          </Card>
        ))}
      </div>

      {[0, 1].map((i) => (
        <Card
          key={i}
          className="border-0 bg-surface text-surface-foreground shadow-lg shadow-black/20"
        >
          <CardHeader>
            <Skeleton className="h-4 w-40" />
          </CardHeader>
          <CardContent className="space-y-3">
            {[0, 1, 2].map((j) => (
              <div key={j} className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-56 max-w-full" />
                <Skeleton className="h-4 w-20 shrink-0" />
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
