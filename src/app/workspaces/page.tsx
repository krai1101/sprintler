import { redirect } from "next/navigation";

export default async function LegacyOrganizations({ searchParams }: PageProps<"/workspaces">) {
  redirect((await searchParams).open === "1" ? "/organizations?open=1" : "/organizations");
}
