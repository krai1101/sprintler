import { SettingsScreen } from "../settings-screen";

export default function IssueLabelsPage({ searchParams }: PageProps<"/settings/issue-labels">) {
  return <SettingsScreen searchParams={searchParams} initialSection="labels" />;
}
