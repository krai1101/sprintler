import { IconLoader2 } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

export function Spinner({ className }: { className?: string }) {
  return <IconLoader2 data-slot="spinner" aria-hidden="true" stroke={2.25} className={cn("size-4 shrink-0 motion-safe:animate-spin", className)} />;
}

export function LoadingStatus({ label, className, iconClassName }: { label: string; className?: string; iconClassName?: string }) {
  return <div role="status" className={cn("grid place-items-center text-muted-foreground", className)}>
    <span className="sr-only">{label}</span>
    <Spinner className={iconClassName} />
  </div>;
}
