import { IconLoader2 } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

export function Spinner({ className }: { className?: string }) {
  return <IconLoader2 data-slot="spinner" aria-hidden="true" stroke={2.25} className={cn("size-4 shrink-0 motion-safe:animate-spin", className)} />;
}

export function LoadingStatus({ label, className }: { label: string; className?: string }) {
  return (
    <div role="status" aria-label={label} className={cn("flex items-center justify-center text-primary", className)}>
      <Spinner />
    </div>
  );
}
