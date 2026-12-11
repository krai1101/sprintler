import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthLayout } from "@/components/auth-layout";
import { defaultAuthDestination } from "@/lib/auth-destination";
import { emailConfigured } from "@/server/email";

export function AuthScreen({ mode, destination = defaultAuthDestination }: { mode: "sign-in" | "sign-up"; destination?: string }) {
  const registering = mode === "sign-up";
  const verification = emailConfigured();
  const canRegister = process.env.NODE_ENV !== "production" || verification;
  const next = destination === defaultAuthDestination ? "" : "?next=" + encodeURIComponent(destination);

  return (
    <AuthLayout title={registering ? "Create your account" : "Sign in"} description={registering ? "Set up your Sprintler account." : "Continue to your Sprintler workspace."}>
      <AuthForm mode={mode} verification={verification} destination={destination} />
      {!registering && verification && <Link href="/forgot-password" className="text-sm text-primary underline-offset-4 hover:underline">Forgot password?</Link>}
      {(registering || canRegister) && (
        <p className="text-sm text-muted-foreground">
          {registering ? "Already have an account? " : "New to Sprintler? "}
          <Link href={(registering ? "/sign-in" : "/sign-up") + next} className="font-medium text-foreground underline underline-offset-4">
            {registering ? "Sign in" : "Create an account"}
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}
