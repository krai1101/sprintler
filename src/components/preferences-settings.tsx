"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { savePreference } from "@/app/settings/preferences/actions";
import { SettingsCard, SettingsRow, SettingsSection } from "@/components/settings-section";
import { ThemePreference } from "@/components/theme";
import { SelectOptions } from "@/components/ui/select";
import type { Preferences } from "@/lib/preferences";
import { preferencesQuery } from "@/lib/settings-queries";

const signInOptions = [
  { value: "auto", label: "Open a space if there’s only one" },
  { value: "spaces", label: "Always show the space directory" },
] as const;

const spaceViewOptions = [
  { value: "auto", label: "Automatic" },
  { value: "board", label: "Board" },
  { value: "backlog", label: "Backlog" },
  { value: "issues", label: "Issues" },
] as const;

export function PreferencesSettings({ userId, initial }: { userId: string; initial: Preferences }) {
  const client = useQueryClient();
  const options = preferencesQuery(userId);
  const { data: preferences } = useQuery({ ...options, initialData: initial });
  const { mutate, isPending: pending, error } = useMutation({
    mutationFn: async ({ key, value }: { key: keyof Preferences; value: string }) => {
      if (!await savePreference(key, value)) throw new Error("Couldn’t save your preference. Try again.");
    },
    onSuccess: async (_, { key, value }) => {
      await client.cancelQueries({ queryKey: options.queryKey, exact: true });
      client.setQueryData(options.queryKey, (current) => ({ ...(current ?? preferences), [key]: value }));
    },
  });

  function save(key: keyof Preferences, value: string | null) {
    if (value === null || value === preferences[key]) return;
    mutate({ key, value });
  }

  return (
    <div className="grid gap-8 sm:gap-10">
      <SettingsSection title="General">
        <SettingsCard>
          <SettingsRow title="After sign-in" description="Choose where to start when you sign in without a direct link.">
            <SelectOptions label="After sign-in" disabled={pending} options={signInOptions} value={preferences.signIn} onValueChange={(value) => save("signIn", value)} />
          </SettingsRow>
          <SettingsRow title="Default space view" description="Choose the first tab you see. Kanban spaces open the board if you select Backlog.">
            <SelectOptions label="Default space view" disabled={pending} options={spaceViewOptions} value={preferences.spaceView} onValueChange={(value) => save("spaceView", value)} />
          </SettingsRow>
        </SettingsCard>
        {error && <p role="alert" className="text-sm text-destructive">Couldn’t save your preference. Try again.</p>}
      </SettingsSection>
      <SettingsSection title="Appearance">
        <SettingsCard>
          <SettingsRow title="Color theme" description="System follows your device’s appearance.">
            <ThemePreference />
          </SettingsRow>
        </SettingsCard>
        <p className="text-xs text-muted-foreground">Preferences apply across organizations in this browser.</p>
      </SettingsSection>
    </div>
  );
}
