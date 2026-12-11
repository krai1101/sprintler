import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OrganizationSetup } from "@/components/organization-setup";
import { PageLoading } from "@/components/page-loading";
import { newOrganizationPath } from "@/lib/organization-paths";
import { settingsOrigin } from "@/lib/settings-navigation";
import { getSession } from "@/server/session";

type Props = PageProps<"/organizations/new">;

export default function NewOrganizationPage(props: Props) {
  return <Suspense fallback={<PageLoading label="Loading organization setup" fullPage />}>
    <NewOrganization {...props} />
  </Suspense>;
}

async function NewOrganization({ searchParams }: Props) {
  const { from } = await searchParams;
  const backTo = settingsOrigin(from).href;
  const session = await getSession();
  if (!session) {
    const destination = newOrganizationPath + "?" + new URLSearchParams({ from: backTo });
    redirect("/sign-in?" + new URLSearchParams({ next: destination }));
  }
  return <OrganizationSetup account={session.user} backTo={backTo} />;
}
