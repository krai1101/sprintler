"use client";

import { IconArrowUp, IconDots, IconPencil, IconTrash } from "@tabler/icons-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Form } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { ActionTooltip } from "@/components/ui/tooltip";
import { apiRequest, errorMessage } from "@/lib/http";
import { issueDetailsQuery } from "@/lib/project-queries";
import { issueSectionPageSize } from "@/lib/project-types";
import { Assignee } from "./issue-meta";
import { MoreIssueItems, useIssueSection } from "./issue-section";
import type { IssueDetails, ProjectData } from "./types";

type Comment = IssueDetails["comments"][number];
type Change =
  | { kind: "post"; body: string }
  | { kind: "edit"; id: string; body: string; expectedBody: string }
  | { kind: "delete"; id: string };

export function IssueComments({ data, issue, readOnly, active }: {
  data: ProjectData; issue: IssueDetails; readOnly: boolean; active: boolean;
}) {
  const client = useQueryClient();
  const options = issueDetailsQuery(data, issue.number);
  const endpoint = `/api/projects/${data.project.id}/issues/${issue.id}/comments`;
  const [draft, setDraft] = useState("");
  const [edit, setEdit] = useState<{ id: string; original: string; body: string }>();
  const [deleting, setDeleting] = useState<string>();
  const deleteCancel = useRef<HTMLButtonElement>(null);
  const editInput = useRef<HTMLTextAreaElement>(null);
  const section = useIssueSection(data, issue, "comments", issue.comments);
  const editingId = section.rows.some(({ id }) => id === edit?.id) ? edit?.id : undefined;
  useEffect(() => {
    if (active && editingId) editInput.current?.focus();
  }, [active, editingId]);
  const { mutate, isPending, variables, error, reset } = useMutation({
    mutationFn: async (change: Change) => {
      if (change.kind === "post") {
        const { comment } = await apiRequest<{ comment: Comment }>(endpoint, { method: "POST", json: { body: change.body } });
        return { kind: "post" as const, comment };
      }
      const path = endpoint + "/" + change.id;
      if (change.kind === "edit") {
        const { body } = await apiRequest<{ body: string }>(path, {
          method: "PATCH", json: { body: change.body, expectedBody: change.expectedBody },
        });
        return { kind: "edit" as const, id: change.id, body };
      }
      await apiRequest(path, { method: "DELETE" });
      return { kind: "delete" as const, id: change.id };
    },
    onSuccess: async (change) => {
      await client.cancelQueries({ queryKey: options.queryKey, exact: true });
      const refill = change.kind === "delete" && Boolean(client.getQueryData(options.queryKey)?.more.comments);
      client.setQueryData(options.queryKey, (current) => {
        if (!current) return current;
        const comments = change.kind === "post"
          ? [change.comment, ...current.comments.filter(({ id }) => id !== change.comment.id)].slice(0, issueSectionPageSize)
          : change.kind === "edit"
            ? current.comments.map((item) => item.id === change.id ? { ...item, body: change.body } : item)
            : current.comments.filter(({ id }) => id !== change.id);
        const more = change.kind === "post" && current.comments.length >= issueSectionPageSize
          ? { ...current.more, comments: true } : current.more;
        return { ...current, comments, more };
      });
      if (change.kind === "post") setDraft("");
      if (change.kind === "edit") setEdit(undefined);
      if (change.kind === "delete") setDeleting(undefined);
      if (refill) await client.invalidateQueries({ queryKey: options.queryKey, exact: true });
      void client.invalidateQueries({ queryKey: section.queryKey });
    },
    onError: (_error, change) => {
      if (change.kind !== "post") void client.invalidateQueries({ queryKey: options.queryKey });
    },
  });
  const message = error && <p role="alert" className="text-xs text-destructive">{errorMessage(error)}</p>;

  return <div hidden={!active} className={active ? "grid gap-3" : "hidden"}>
    {!readOnly && <Form onSubmit={(event) => {
      event.preventDefault();
      const body = draft.trim();
      if (body && !isPending) mutate({ kind: "post", body });
    }} className="flex items-end gap-2 rounded-lg border bg-card p-2 shadow-xs focus-within:border-ring/50">
      <Textarea rows={1} aria-label="Write a comment" placeholder="Leave a comment…" maxLength={4000}
        value={draft} disabled={isPending} onChange={(event) => { setDraft(event.target.value); if (error) reset(); }}
        className="min-h-8 max-h-36 min-w-0 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1.5 shadow-none focus-visible:ring-0 dark:bg-transparent" />
      <ActionTooltip label="Post comment" render={
        <Button type="submit" size="icon-sm" aria-label="Post comment" disabled={isPending || !draft.trim()}
          aria-busy={isPending && variables?.kind === "post"}><IconArrowUp aria-hidden /></Button>
      } />
    </Form>}
    {(variables?.kind === "post" || (variables?.kind === "edit" && !editingId)) && message}
    {section.rows.map((item) => <article key={item.id} className="grid min-w-0 gap-2 rounded-lg border bg-card px-4 py-3">
      <header className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1">
        <Assignee name={item.author ?? "Former member"} label />
        <time className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleDateString()}</time>
        {!readOnly && item.authorId === data.userId && <div className="ml-auto">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" aria-label="Comment actions"
              disabled={isPending || Boolean(editingId)} />}><IconDots aria-hidden /></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => { reset(); setEdit({ id: item.id, original: item.body, body: item.body }); }}>
                <IconPencil aria-hidden /> Edit comment
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => { reset(); setDeleting(item.id); }}>
                <IconTrash aria-hidden /> Delete comment
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>}
      </header>
      {edit?.id === item.id && !readOnly ? <Form className="grid gap-2" onSubmit={(event) => {
        event.preventDefault();
        const body = edit.body.trim();
        if (body && body !== edit.original && !isPending) mutate({ kind: "edit", id: edit.id, body, expectedBody: edit.original });
      }}>
        <Textarea ref={editInput} rows={1} aria-label="Edit comment" value={edit.body} maxLength={4000} disabled={isPending}
          className="min-h-9 max-h-48 resize-none" onChange={(event) => setEdit({ ...edit, body: event.target.value })} />
        {variables?.kind === "edit" && message}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={isPending} onClick={() => { reset(); setEdit(undefined); }}>Cancel</Button>
          <Button type="submit" size="sm" disabled={isPending || !edit.body.trim() || edit.body.trim() === edit.original}
            aria-busy={isPending && variables?.kind === "edit"}>Save changes</Button>
        </div>
      </Form> : <p className="whitespace-pre-wrap wrap-break-word text-[0.9375rem] leading-6">{item.body}</p>}
    </article>)}
    <MoreIssueItems section={section} label="Load older comments" />
    {readOnly && !section.rows.length && <p className="text-sm text-muted-foreground">No comments yet.</p>}
    {deleting && <Dialog open onOpenChange={(open) => { if (!open && !isPending) { reset(); setDeleting(undefined); } }}>
      <DialogContent initialFocus={deleteCancel} showCloseButton={!isPending}>
        <DialogHeader><DialogTitle>Delete comment?</DialogTitle><DialogDescription>This permanently removes your comment from the issue.</DialogDescription></DialogHeader>
        {variables?.kind === "delete" && message}
        <DialogFooter>
          <Button ref={deleteCancel} variant="outline" size="sm" disabled={isPending} onClick={() => { reset(); setDeleting(undefined); }}>Cancel</Button>
          <Button variant="destructive" size="sm" disabled={isPending} aria-busy={isPending && variables?.kind === "delete"}
            onClick={() => mutate({ kind: "delete", id: deleting })}>Delete comment</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>}
  </div>;
}
