import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OrganizationSetup } from "@/components/organization-setup";
import { PageLoading } from "@/components/page-loading";
import { organizationPath } from "@/lib/organization-paths";
import { readPreferences } from "@/server/preferences";
import { getSession } from "@/server/session";
import { preferredOrganization } from "@/server/workspaces";

export default function OrganizationsPage() {
  return <Suspense fallback={<PageLoading label="Loading organization" fullPage />}><OrganizationEntry /></Suspense>;
}

async function OrganizationEntry() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const workspace = await preferredOrganization(session.user.id);
  if (workspace) {
    const { signIn } = await readPreferences();
    redirect(organizationPath(workspace.slug) + (signIn === "auto" ? "?open=1" : ""));
  }

  return <OrganizationSetup account={session.user} />;
}
