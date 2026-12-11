import { notFound, redirect } from "next/navigation";
import { organizationPath } from "@/lib/organization-paths";
import { getSession } from "@/server/session";
import { findWorkspace } from "@/server/workspaces";

export default async function LegacyOrganization({ params, searchParams }: PageProps<"/workspaces/[id]">) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const organization = await findWorkspace(session.user.id, (await params).id);
  if (!organization) notFound();
  redirect(organizationPath(organization.slug) + ((await searchParams).open === "1" ? "?open=1" : ""));
}
