import { cn } from "@/lib/utils";

export function OrganizationMark({ name, className }: { name: string; className?: string }) {
  return <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-md bg-muted text-[10px] font-semibold text-foreground", className)}>
    {Array.from(name.trim())[0]?.toUpperCase()}
  </span>;
}
