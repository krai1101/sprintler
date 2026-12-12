import { cn } from "@/lib/utils";
import { avatarColorClass } from "@/lib/avatar-color";

export function OrganizationMark({ name, className }: { name: string; className?: string }) {
  return <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-md text-[10px] font-semibold", avatarColorClass, className)}>
    {Array.from(name.trim())[0]?.toUpperCase()}
  </span>;
}
