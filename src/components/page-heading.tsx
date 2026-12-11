import type { ReactNode } from "react";

export function PageHeading({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <div className="flex flex-wrap items-start justify-between gap-4">
    <div className="grid min-w-0 gap-1.5">
      <h1 className="wrap-break-word text-2xl leading-tight font-semibold tracking-[-0.035em] sm:text-[1.875rem]">{title}</h1>
      {description && <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>;
}
