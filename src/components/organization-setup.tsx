import { IconArrowLeft } from "@tabler/icons-react";
import Link from "next/link";
import { AccountActions } from "@/components/account-actions";
import { Brand } from "@/components/brand";
import { WorkspaceForm } from "@/components/workspace-form";

export function OrganizationSetup({ account, backTo }: {
  account: { name: string; email: string };
  backTo?: string;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex min-h-16 items-center justify-between border-b bg-background px-5 sm:px-8">
        <Brand href={backTo ?? "/organizations"} />
        <AccountActions name={account.name} email={account.email} />
      </header>
      <main className="mx-auto grid w-full max-w-md gap-7 px-5 pt-8 pb-12 sm:pt-16">
        {backTo && <Link href={backTo} className="inline-flex w-fit items-center gap-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
          <IconArrowLeft className="size-4" aria-hidden="true" /> Back to Sprintler
        </Link>}
        <div className="grid gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">{backTo ? "Create an organization" : "Create your first organization"}</h1>
          <p className="text-sm text-muted-foreground">You can add spaces and invite members after setup.</p>
        </div>
        <section className="rounded-xl border bg-card p-5 sm:p-6">
          <WorkspaceForm />
        </section>
      </main>
    </div>
  );
}
