import { Suspense, type ReactNode } from "react";
import { PageLoading } from "@/components/page-loading";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoading label="Loading organization" fullPage />}>{children}</Suspense>
  );
}
