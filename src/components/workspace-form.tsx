"use client";

import { Form } from "@/components/ui/form";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest, errorMessage } from "@/lib/http";
import { organizationPath, slugMaxLength, slugPattern, suggestSlug } from "@/lib/organization-paths";

export function WorkspaceForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState<string>();
  const organizationSlug = slug ?? suggestSlug(name);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      const { workspace } = await apiRequest<{ workspace: { slug: string } }>("/api/workspaces", {
        method: "POST",
        json: { name, slug: organizationSlug },
      });
      router.replace(organizationPath(workspace.slug));
      router.refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <Form onSubmit={submit} className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor="organization-name">Organization name</Label>
        <Input id="organization-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Acme Engineering" maxLength={80} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="organization-slug">Organization URL</Label>
        <div className="flex min-w-0 items-center rounded-md border border-input bg-background focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/35">
          <span className="self-stretch border-r px-2.5 grid place-items-center text-sm text-muted-foreground">sprintler.com/</span>
          <Input id="organization-slug" value={organizationSlug} onChange={(event) => setSlug(event.target.value.toLowerCase())}
            placeholder="acme" pattern={slugPattern.source} maxLength={slugMaxLength} autoCapitalize="none" spellCheck={false}
            className="rounded-none border-0 bg-transparent focus-visible:ring-0" required />
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="mt-1 w-full" disabled={pending} aria-busy={pending}>Create organization</Button>
    </Form>
  );
}
