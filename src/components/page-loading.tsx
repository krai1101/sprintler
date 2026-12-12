import { LoadingStatus } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export function PageLoading({ label, fullPage = false, className }: { label: string; fullPage?: boolean; className?: string }) {
  return <LoadingStatus label={label} iconClassName="size-5" className={cn(fullPage ? "min-h-dvh" : "min-h-48", className)} />;
}
