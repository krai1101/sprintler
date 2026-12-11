"use client";

import { Button } from "@/components/ui/button";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <section className="mx-auto grid max-w-md justify-items-start gap-3 px-5 py-14">
      <h1 className="text-xl font-semibold">Could not load this organization</h1>
      <p className="text-sm text-muted-foreground">Try again in a moment.</p>
      <Button variant="outline" onClick={reset}>Retry</Button>
    </section>
  );
}
