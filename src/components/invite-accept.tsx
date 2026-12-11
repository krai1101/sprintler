"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { organizationPath } from "@/lib/organization-paths";
import { apiRequest, errorMessage } from "@/lib/http";

export function InviteAccept({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function accept() {
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<{ organizationSlug: string }>("/api/invitations/accept", { method: "POST", json: { token } });
      router.replace(organizationPath(result.organizationSlug));
      router.refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return <div className="grid gap-2">
    <Button onClick={accept} disabled={busy} aria-busy={busy}>Accept invitation</Button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
