import Link from "next/link";
import { PublicHeader } from "@/components/public-header";
import { IssuePreview } from "@/components/issue-preview";
import { buttonVariants } from "@/components/ui/button";
import { emailConfigured } from "@/server/email";

export default function HomePage() {
  const canRegister = process.env.NODE_ENV !== "production" || emailConfigured();

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <PublicHeader />
      <main className="flex-1">
        <section className="mx-auto grid max-w-7xl items-center gap-8 px-5 pt-10 pb-12 md:px-8 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:gap-12 lg:px-10 lg:pt-20 lg:pb-24">
          <div className="grid justify-items-start gap-5">
            <h1 className="max-w-[13ch] text-[clamp(2.65rem,6vw,5rem)] leading-[1.01] font-semibold tracking-[-0.055em]">From backlog to shipped.</h1>
            <p className="max-w-[44ch] text-base leading-7 text-muted-foreground sm:text-lg">
              Plan sprints, track issues, and see what shipped. Run Scrum with a backlog or keep work moving on a Kanban board.
            </p>
            <div className="grid justify-items-start gap-2">
              <Link href={canRegister ? "/sign-up" : "/sign-in"} className={buttonVariants({ size: "lg" })}>{canRegister ? "Start free trial" : "Sign in"}</Link>
            </div>
          </div>
          <IssuePreview />
        </section>
        <div className="border-y bg-canvas">
          <section aria-labelledby="spaces-heading" className="mx-auto grid max-w-7xl gap-4 px-5 py-7 sm:px-8 md:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] md:items-baseline lg:gap-12 lg:px-10">
            <h2 id="spaces-heading" className="text-lg font-semibold tracking-tight">One organization, a space for each team</h2>
            <p className="max-w-[62ch] text-sm leading-6 text-muted-foreground">Give each project its own Space and workflow. Keep epics, stories, bugs, and the conversations around them in the Space where the team works.</p>
          </section>
        </div>
      </main>
    </div>
  );
}
