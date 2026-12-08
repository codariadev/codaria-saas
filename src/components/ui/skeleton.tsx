import { cn } from "cn"

// Skeleton no estilo shadcn. O fundo é branco sutil sobre o escuro
// (bg-white/10), o mesmo tom dos badges e superfícies secundárias
// do app — nada de cor nova.
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-md bg-white/10", className)}
      {...props}
    />
  )
}

export { Skeleton }
