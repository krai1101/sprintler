import { notFound } from "next/navigation";
import { PasswordForm } from "@/components/password-form";
import { emailConfigured } from "@/server/email";

export default function ForgotPasswordPage() {
  if (!emailConfigured()) notFound();
  return <PasswordForm />;
}
