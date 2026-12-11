import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthScreen } from "@/components/auth-screen";
import { PageLoading } from "@/components/page-loading";
import { authDestination } from "@/lib/auth-destination";
import { emailConfigured } from "@/server/email";

async function SignUp({ searchParams }: PageProps<"/sign-up">) {
  const { next } = await searchParams;
  const destination = authDestination(next);
  if (process.env.NODE_ENV === "production" && !emailConfigured()) redirect("/sign-in?next=" + encodeURIComponent(destination));

  return <AuthScreen mode="sign-up" destination={destination} />;
}

export default function SignUpPage(props: PageProps<"/sign-up">) {
  return <Suspense fallback={<PageLoading label="Loading sign-up" fullPage />}><SignUp {...props} /></Suspense>;
}
