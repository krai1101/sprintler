import { SettingsScreen } from "./settings-screen";

export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  return <SettingsScreen searchParams={searchParams} />;
}
