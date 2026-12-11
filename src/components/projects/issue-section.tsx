"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/http";
import { issueDetailsKey } from "@/lib/project-queries";
import type { IssueDetails, ProjectData } from "./types";

type SectionRows = { comments: IssueDetails["comments"]; history: IssueDetails["activity"]; children: IssueDetails["children"] };
type Section = keyof SectionRows;

export function useIssueSection<Key extends Section>(data: ProjectData, issue: IssueDetails | undefined, section: Key, first: SectionRows[Key]) {
  const [requested, setRequested] = useState(false);
  const queryKey = [...issueDetailsKey(data, issue?.number ?? 0), "section", section] as const;
  const query = useInfiniteQuery({
    queryKey,
    enabled: Boolean(issue && requested),
    initialPageParam: 2,
    queryFn: ({ pageParam, signal }) => apiRequest<{ rows: SectionRows[Key]; hasNext: boolean }>(
      `/api/projects/${data.project.id}/issues/${issue?.id}/${section}?page=${pageParam}`, { signal }),
    getNextPageParam: (last, _pages, previousPage) => last.hasNext ? previousPage + 1 : undefined,
  });
  type Row = SectionRows[Key][number];
  const older = requested ? query.data?.pages.flatMap<Row>(({ rows }) => rows) ?? [] : [];
  const rows = [...new Map([...first, ...older].map((row) => [row.id, row])).values()] as SectionRows[Key];
  const hasNext = requested && query.data ? query.hasNextPage : Boolean(issue?.more[section]);
  function load() {
    if (!requested) setRequested(true);
    else if (!query.data || query.isRefetchError) void query.refetch();
    else void query.fetchNextPage();
  }
  return { rows, hasNext, load, loading: requested && query.isFetching, error: requested && query.isError, queryKey };
}

export function MoreIssueItems({ section, label }: {
  section: { hasNext: boolean; load: () => void; loading: boolean; error: boolean }; label: string;
}) {
  if (!section.hasNext && !section.error) return null;
  return <Button variant="ghost" size="sm" className="w-fit text-muted-foreground" disabled={section.loading}
    aria-busy={section.loading} onClick={section.load}>{section.error ? "Retry" : label}</Button>;
}
