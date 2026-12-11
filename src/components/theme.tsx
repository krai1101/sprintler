"use client";

import { ThemeProvider, useTheme } from "next-themes";
import { useSyncExternalStore, type ReactNode } from "react";
import { SelectOptions } from "@/components/ui/select";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;
const themeOptions = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function AppTheme({ children }: { children: ReactNode }) {
  return <ThemeProvider attribute="class" defaultTheme="system" enableSystem>{children}</ThemeProvider>;
}

export function ThemePreference() {
  const mounted = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const { theme, setTheme } = useTheme();
  const current = mounted && (theme === "light" || theme === "dark") ? theme : "system";

  return (
    <fieldset disabled={!mounted}>
      <legend className="sr-only">Color theme</legend>
      <SelectOptions label="Color theme" disabled={!mounted} options={themeOptions} value={current}
        onValueChange={(next) => { if (next) setTheme(next); }} />
    </fieldset>
  );
}
