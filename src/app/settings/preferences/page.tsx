import { SettingsScreen } from "../settings-screen";

export default function PreferencesPage({ searchParams }: PageProps<"/settings/preferences">) {
  return <SettingsScreen searchParams={searchParams} initialSection="preferences" />;
}
