import Link from "next/link";
import { Brand } from "@/components/brand";
import { buttonVariants } from "@/components/ui/button";
import { defaultAuthDestination } from "@/lib/auth-destination";

export function PublicHeader() {
  return (
    <header className="border-b bg-background">
      <nav aria-label="Main navigation" className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2 sm:px-8 lg:px-10">
        <Brand />
        <div className="flex items-center gap-1 sm:gap-2">
          <Link href="/pricing" className={buttonVariants({ variant: "ghost", size: "sm" })}>Pricing</Link>
          <Link href={defaultAuthDestination} className={buttonVariants({ variant: "outline", size: "sm" })}>Open app</Link>
        </div>
      </nav>
    </header>
  );
}
