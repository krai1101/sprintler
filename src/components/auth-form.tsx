"use client";

import { Form } from "@/components/ui/form";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { maximumPasswordLength, minimumPasswordLength } from "@/lib/auth-policy";

export function AuthForm({ mode, verification, destination }: { mode: "sign-in" | "sign-up"; verification: boolean; destination: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const registering = mode === "sign-up";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    setPending(true);
    setError("");

    try {
      const result = registering
        ? await authClient.signUp.email({ name: String(data.get("name") ?? "").trim(), email, password, callbackURL: destination })
        : await authClient.signIn.email({ email, password, callbackURL: destination });

      if (result.error) {
        if (result.error.code === "EMAIL_NOT_VERIFIED" && verification) { setSent(true); return; }
        setError(registering ? "Could not create the account. Check your details and try again." : "Could not sign in with those details.");
        return;
      }

      if (registering && verification) { setSent(true); return; }
      queryClient.clear();
      router.replace(destination);
      router.refresh();
    } catch {
      setError("Could not connect. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  if (sent) return <p role="status" className="rounded-lg border bg-muted px-3 py-3 text-sm">Check your inbox for a link to verify your email address.</p>;

  return (
    <Form onSubmit={submit} className="grid gap-4">
      {registering && (
        <div className="grid gap-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" autoComplete="name" maxLength={80} required />
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={registering ? "new-password" : "current-password"}
          minLength={registering ? minimumPasswordLength : undefined}
          maxLength={maximumPasswordLength}
          aria-describedby={registering ? "password-hint" : undefined}
          required
        />
        {registering && <p id="password-hint" className="text-xs text-muted-foreground">Use at least {minimumPasswordLength} characters.</p>}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={pending} aria-busy={pending} className="w-full">
        {registering ? "Create account" : "Sign in"}
      </Button>
    </Form>
  );
}
