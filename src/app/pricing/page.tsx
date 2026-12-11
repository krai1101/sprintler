import { IconCheck } from "@tabler/icons-react";
import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { buttonVariants } from "@/components/ui/button";
import { emailConfigured } from "@/server/email";

const features = [
  "Scrum sprint planning, backlogs, and Kanban boards",
  "Organization membership and private space access",
  "Custom issue labels shared across the organization",
  "Subtasks, comments, and issue activity",
  "CSV issue import and export",
];

export default function PricingPage() {
  const canRegister = process.env.NODE_ENV !== "production" || emailConfigured();
  return <div className="min-h-dvh bg-background">
    <PublicHeader />
    <main className="mx-auto grid max-w-4xl gap-9 px-5 py-12 sm:px-8 sm:py-20">
      <h1 className="text-center text-4xl font-semibold tracking-[-0.045em] sm:text-5xl">Sprintler pricing</h1>
      <section aria-label="Sprintler plan" className="grid overflow-hidden rounded-2xl border md:grid-cols-2">
        <div className="grid content-start justify-items-start gap-4 bg-canvas p-6 sm:p-8">
          <p><strong className="text-5xl font-semibold tracking-[-0.05em]">$2</strong> <span className="text-sm text-muted-foreground">USD per user / month</span></p>
          <p className="text-sm leading-6 text-muted-foreground">14 days free, no card required. One monthly invoice per organization.</p>
          <Link href={canRegister ? "/sign-up" : "/sign-in"} className={buttonVariants()}>{canRegister ? "Start free trial" : "Sign in"}</Link>
        </div>
        <div className="grid content-center gap-3 p-6 sm:p-8">
          <h2 className="text-sm font-semibold">Included in the plan</h2>
          <ul className="grid gap-3">
            {features.map((feature) => <li key={feature} className="flex items-center gap-2.5 text-sm"><IconCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />{feature}</li>)}
          </ul>
        </div>
      </section>
    </main>
  </div>;
}
