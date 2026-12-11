import { type ReactNode } from "react";

export function SettingsSection({ title, description, children }: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid min-w-0 gap-3">
      <div className="space-y-1">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {description && <p className="text-xs leading-5 text-muted-foreground">{description}</p>}
      </div>
      <div className="grid min-w-0 gap-4">{children}</div>
    </section>
  );
}

export function SettingsCard({ children }: { children: ReactNode }) {
  return <div className="min-w-0 divide-y divide-border/70 rounded-lg border bg-card">{children}</div>;
}

export function SettingsRow({ title, htmlFor, description, children }: { title: string; htmlFor?: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 px-4 py-3.5 sm:min-h-[3.875rem] sm:flex-row sm:items-center sm:justify-between sm:gap-5">
      <div className="min-w-0 space-y-0.5">
        {htmlFor ? <label htmlFor={htmlFor} className="block text-sm font-medium">{title}</label>
          : <p className="text-sm font-medium">{title}</p>}
        {description && <p className="wrap-anywhere text-xs leading-5 text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="min-w-0 sm:max-w-[50%] sm:shrink-0">{children}</div>}
    </div>
  );
}
