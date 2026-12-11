import { Suspense } from "react";
import { AuthScreen } from "@/components/auth-screen";
import { PageLoading } from "@/components/page-loading";
import { authDestination } from "@/lib/auth-destination";

async function SignIn({ searchParams }: PageProps<"/sign-in">) {
  const { next } = await searchParams;
  return <AuthScreen mode="sign-in" destination={authDestination(next)} />;
}

export default function SignInPage(props: PageProps<"/sign-in">) {
  return <Suspense fallback={<PageLoading label="Loading sign-in" fullPage />}><SignIn {...props} /></Suspense>;
}
