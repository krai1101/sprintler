import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { defaultAuthDestination } from "@/lib/auth-destination";

export function NotFoundMessage() {
  return (
    <div className="grid w-full max-w-sm justify-items-start gap-3">
      <p className="font-mono text-sm text-muted-foreground">404</p>
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm leading-6 text-muted-foreground">Check the URL or head back to Sprintler.</p>
      <Link href={defaultAuthDestination} className={buttonVariants({ className: "mt-2" })}>Back to app</Link>
    </div>
  );
}
