import { Suspense } from "react";
import { AuthScreen } from "@/components/auth-screen";
import { PageLoading } from "@/components/page-loading";
import { authDestination } from "@/lib/auth-destination";

async function SignUp({ searchParams }: PageProps<"/sign-up">) {
  const { next } = await searchParams;
  const destination = authDestination(next);

  return <AuthScreen mode="sign-up" destination={destination} />;
}

export default function SignUpPage(props: PageProps<"/sign-up">) {
  return <Suspense fallback={<PageLoading label="Loading sign-up" fullPage />}><SignUp {...props} /></Suspense>;
}
