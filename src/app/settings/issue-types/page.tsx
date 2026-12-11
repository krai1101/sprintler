import { SettingsScreen } from "../settings-screen";

export default function IssueTypesPage({ searchParams }: PageProps<"/settings/issue-types">) {
  return <SettingsScreen searchParams={searchParams} initialSection="labels" />;
}
