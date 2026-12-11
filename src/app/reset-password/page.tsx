import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PasswordForm } from "@/components/password-form";
import { PageLoading } from "@/components/page-loading";
import { emailConfigured } from "@/server/email";

async function Reset({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  if (!emailConfigured()) notFound();
  return <PasswordForm reset token={typeof token === "string" ? token : undefined} />;
}

export default function ResetPage(props: PageProps<"/reset-password">) {
  return <Suspense fallback={<PageLoading label="Loading password reset" fullPage />}><Reset {...props} /></Suspense>;
}
