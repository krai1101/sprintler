import "server-only";

import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { cache, type ReactNode } from "react";
import { issueDetailsKey, projectQueryKey } from "@/lib/project-queries";
import type { IssueDetails, ProjectData } from "./types";

// Date snapshots before fetching so a slow server response cannot replace a newer client write.
export const projectSnapshotTime = cache(() => Date.now());

export function ProjectQueryBoundary({ data, issue, updatedAt, children }: {
  data: ProjectData;
  issue?: IssueDetails;
  updatedAt: number;
  children: ReactNode;
}) {
  const client = new QueryClient();
  client.setQueryData(projectQueryKey(data), data, { updatedAt });
  if (issue) client.setQueryData(issueDetailsKey(data, issue.number), issue, { updatedAt });
  return <HydrationBoundary state={dehydrate(client)}>{children}</HydrationBoundary>;
}
