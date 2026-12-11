import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { organizationPath } from "@/lib/organization-paths";
import { settingsHref } from "@/lib/settings-navigation";
import { getSession } from "@/server/session";
import { findWorkspace } from "@/server/workspaces";

type Props = PageProps<"/workspaces/[id]/settings">;

export default function LegacyWorkspaceSettingsPage(props: Props) {
  return <Suspense><SettingsRedirect {...props} /></Suspense>;
}

async function SettingsRedirect({ params, searchParams }: Props): Promise<never> {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const organization = await findWorkspace(session.user.id, id);
  if (!organization) notFound();
  const { billing } = await searchParams;
  redirect(settingsHref(billing === "success" ? "billing" : "workspace", organizationPath(organization.slug)));
}
