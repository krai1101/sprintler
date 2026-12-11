"use client";

import { IconArrowRight, IconListDetails, IconRotate } from "@tabler/icons-react";
import { useState } from "react";
import { IssueLabelChips } from "@/components/projects/issue-labels";
import { IssueStatusMark } from "@/components/projects/issue-meta";
import { Button } from "@/components/ui/button";
import { starterIssueTypes } from "@/lib/issue-catalog";
import { cn } from "@/lib/utils";

const steps = [
  { status: "To Do", category: "todo", action: "Start work" },
  { status: "In Progress", category: "in_progress", action: "Mark done" },
  { status: "Done", category: "done", action: "Reset example" },
] as const;
const labels = starterIssueTypes.filter(({ id }) => id === "story");

export function IssuePreview() {
  const [position, setPosition] = useState(0);
  const step = steps[position];

  return (
    <section aria-labelledby="issue-preview-title" className="min-w-0 rounded-2xl border bg-canvas">
      <header className="border-b px-4 py-3.5 sm:px-5">
        <h2 id="issue-preview-title" className="flex items-center gap-2 text-sm font-semibold">
          <IconListDetails className="size-4 text-muted-foreground" aria-hidden />
          Follow an issue
        </h2>
      </header>
      <div className="grid sm:grid-cols-[8.5rem_minmax(0,1fr)]">
        <ol aria-label="Issue workflow" className="flex flex-wrap gap-1 border-b p-2.5 sm:flex-col sm:border-r sm:border-b-0">
          {steps.map(({ status, category }, index) => (
            <li key={status}>
              <Button type="button" variant="ghost" size="sm" aria-current={index === position ? "step" : undefined}
                onClick={() => setPosition(index)} className={cn(
                  "w-full justify-start rounded-md px-2 text-muted-foreground",
                  index === position && "bg-action/10 text-foreground hover:bg-action/15",
                )}>
                <IssueStatusMark name="" category={category} />
                {status}
              </Button>
            </li>
          ))}
        </ol>
        <div className="grid min-w-0 content-start gap-3 p-3 sm:p-5">
          <article className="grid min-w-0 gap-3 rounded-xl border bg-card p-4">
            <div className="font-mono text-xs text-muted-foreground">WEB-24</div>
            <div className="grid gap-1">
              <h3 className="text-base font-semibold tracking-tight">Write the onboarding guide</h3>
              <p className="text-sm leading-5 text-muted-foreground">Help new teammates find their spaces and create their first issue.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-1 text-xs">
                <IssueStatusMark name="" category={step.category} />
                <span className="sr-only">Status: </span>{step.status}
              </span>
              <IssueLabelChips labels={labels} />
            </div>
          </article>
          <Button type="button" className="w-fit" variant="outline" size="sm" onClick={() => setPosition((value) => (value + 1) % steps.length)}>
            {step.action}{step.category === "done" ? <IconRotate aria-hidden /> : <IconArrowRight aria-hidden />}
          </Button>
        </div>
      </div>
    </section>
  );
}
