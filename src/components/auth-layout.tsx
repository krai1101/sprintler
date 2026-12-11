import type { ReactNode } from "react";
import { Brand } from "@/components/brand";

export function AuthLayout({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] bg-background">
      <header className="mx-auto flex min-h-16 w-full max-w-6xl items-center px-5 sm:px-8"><Brand /></header>
      <section className="mx-auto w-full max-w-md self-center px-6 pt-8 pb-16 sm:px-8">
        <div className="mb-8 grid gap-2.5">
          <h1 className="text-3xl leading-tight font-semibold tracking-[-0.04em] sm:text-4xl">{title}</h1>
          {description && <p className="text-sm leading-6 text-muted-foreground">{description}</p>}
        </div>
        <div className="grid gap-5">{children}</div>
      </section>
    </main>
  );
}
