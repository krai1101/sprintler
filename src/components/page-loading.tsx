import { LoadingStatus } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export function PageLoading({ label, fullPage = false }: { label: string; fullPage?: boolean }) {
  return (
    <LoadingStatus label={label} className={cn("px-5 py-8 [&_svg]:size-5", fullPage ? "min-h-dvh" : "min-h-72")} />
  );
}
