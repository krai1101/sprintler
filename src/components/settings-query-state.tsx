"use client";

import { LoadingStatus } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/http";

export function SettingsQueryState({ error, retry }: { error: Error | null; retry: () => void }) {
  if (!error) return <LoadingStatus label="Loading settings" className="py-10" />;
  return <div className="flex flex-wrap items-center gap-3 text-sm text-destructive">
    <p role="alert">{errorMessage(error)}</p>
    <Button variant="outline" size="sm" onClick={retry}>Retry</Button>
  </div>;
}
