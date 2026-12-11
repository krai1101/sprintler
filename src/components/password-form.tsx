"use client";

import { Form } from "@/components/ui/form";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthLayout } from "./auth-layout";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { authClient } from "@/lib/auth-client";
import { maximumPasswordLength, minimumPasswordLength } from "@/lib/auth-policy";

export function PasswordForm({ token, reset = false }: { token?: string; reset?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = reset
        ? await authClient.resetPassword({ token, newPassword: String(data.get("password") ?? "") })
        : await authClient.requestPasswordReset({ email: String(data.get("email") ?? "").trim(), redirectTo: "/reset-password" });
      if (result.error && reset) {
        setError("This reset link is invalid or expired. Request a new one.");
      } else {
        setMessage(reset ? "Password updated. You can sign in again." : "If an account exists, a reset link is on its way.");
      }
    } catch {
      setError("Could not connect. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={reset ? "Choose a new password" : "Reset your password"}>
      {message ? <p role="status" className="text-sm">{message}</p>
        : reset && !token ? <p role="alert" className="text-sm">This reset link is invalid or expired. <Link href="/forgot-password" className="underline">Request a new one.</Link></p>
        : <Form onSubmit={submit} className="grid gap-3">
          {reset ? <label className="grid gap-2 text-sm font-medium">New password
            <Input name="password" type="password" autoComplete="new-password" minLength={minimumPasswordLength} maxLength={maximumPasswordLength} required />
          </label> : <label className="grid gap-2 text-sm font-medium">Email
            <Input name="email" type="email" autoComplete="email" maxLength={254} required />
          </label>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy} aria-busy={busy}>{reset ? "Save password" : "Send reset link"}</Button>
        </Form>}
      <Link href="/sign-in" className="text-sm text-primary hover:underline">Back to sign in</Link>
    </AuthLayout>
  );
}
