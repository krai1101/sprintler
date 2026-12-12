"use client";

import { IconArrowUp, IconChevronDown, IconChevronUp, IconPencil, IconTrash } from "@tabler/icons-react";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { LoadingStatus } from "@/components/ui/spinner";
import { ActionTooltip } from "@/components/ui/tooltip";
import { apiRequest, errorMessage } from "@/lib/http";
import { issueDetailsQuery } from "@/lib/project-queries";
import { issueSectionPageSize } from "@/lib/project-types";
import { commentLimit } from "@/lib/rich-text";
import { ActivityTime } from "./activity-time";
import { Assignee } from "./issue-meta";
import { MoreIssueItems, useIssueSection } from "./issue-section";
import { RichText } from "./rich-text";
import { RichTextInput } from "./rich-text-input";
import type { IssueDetails, ProjectData } from "./types";

type Comment = IssueDetails["comments"][number];
type CommentTarget = Pick<Comment, "id" | "parentId">;
type PendingPost = { item: Comment; saved: boolean };
type ReplyPage = { rows: Comment[]; hasNext: boolean };
type Change =
  | { kind: "post"; body: string; parentId?: string }
  | ({ kind: "edit"; body: string; expectedBody: string } & CommentTarget)
  | ({ kind: "delete" } & CommentTarget);

function PostButton({ label, disabled }: { label: string; disabled: boolean }) {
  return <ActionTooltip label={label} render={<Button type="submit" variant={disabled ? "ghost" : "default"}
    size="icon-sm" aria-label={label} disabled={disabled}><IconArrowUp className="size-3.5" aria-hidden /></Button>} />;
}

function CommentThread({ item, endpoint, queryKey, viewerName, readOnly, pending, pendingReply, message, postReply, renderEntry }: {
  item: Comment;
  endpoint: string;
  queryKey: readonly unknown[];
  viewerName: string;
  readOnly: boolean;
  pending: boolean;
  pendingReply?: PendingPost;
  message?: ReactNode;
  postReply: (body: string) => Promise<unknown>;
  renderEntry: (item: Comment, preview?: boolean) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const replyButton = useRef<HTMLButtonElement>(null);
  const composerId = useId();
  const repliesId = useId();
  const mayReply = !readOnly && !item.deletedAt;
  const replies = useInfiniteQuery({
    queryKey,
    enabled: expanded && item.replyCount > 0,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => apiRequest<ReplyPage>(`${endpoint}/${item.id}?page=${pageParam}`, { signal }),
    getNextPageParam: (last, _pages, page) => last.hasNext ? page + 1 : undefined,
  });
  const rows = [...new Map(replies.data?.pages.flatMap(({ rows }) => rows.map((entry) => [entry.id, entry] as const))).values()].reverse();
  const preview = pendingReply && !rows.some((entry) => entry.id === pendingReply.item.id) ? pendingReply : undefined;
  const replyCount = item.replyCount + (pendingReply && !pendingReply.saved ? 1 : 0);

  return <article className="grid min-w-0 gap-1.5">
    {renderEntry(item)}
    {(mayReply || replyCount > 0) && <div className="ml-[2.125rem] flex flex-wrap items-center gap-1">
      {mayReply && <Button ref={replyButton} type="button" variant="ghost" size="xs" className="text-muted-foreground"
        disabled={pending} aria-expanded={composing} aria-controls={composing ? composerId : undefined}
        onClick={() => setComposing(!composing)}>Reply</Button>}
      {replyCount > 0 && <Button type="button" variant="ghost" size="xs" className="text-action hover:text-action"
        aria-expanded={expanded} aria-controls={repliesId} onClick={() => setExpanded(!expanded)}>
        {expanded ? <IconChevronUp aria-hidden /> : <IconChevronDown aria-hidden />}
        {expanded ? "Hide replies" : `${replyCount} ${replyCount === 1 ? "reply" : "replies"}`}
      </Button>}
    </div>}
    {mayReply && composing && <Form id={composerId} aria-busy={Boolean(pendingReply)} className="ml-[2.125rem] min-w-0"
      onSubmit={(event) => {
        event.preventDefault();
        const body = draft.trim();
        if (!body || pending) return;
        setDraft("");
        setExpanded(true);
        void postReply(body).then(() => setComposing(false)).catch(() => setDraft(body));
      }}>
      <div className="flex min-h-8 items-start gap-2">
        <div className="flex pt-2">
          <Assignee name={viewerName} compact decorative />
        </div>
        <RichTextInput autoFocus label="Write a reply" placeholder="Leave a reply…" maxLength={commentLimit}
          value={draft} onChange={setDraft} disabled={pending} className="flex-1 border-b border-border focus-within:border-ring"
          elementClassName="min-h-8 max-h-40 overflow-y-auto py-1.5 text-sm" onKeyDown={(event) => {
            if (event.key !== "Escape" || event.nativeEvent.isComposing || pending) return;
            event.preventDefault();
            event.stopPropagation();
            setComposing(false);
            replyButton.current?.focus();
          }} />
        <PostButton label="Post reply" disabled={pending || !draft.trim()} />
      </div>
      {message}
    </Form>}
    <div id={repliesId} hidden={!expanded || (!replyCount && !preview)} className="ml-[2.125rem] min-w-0">
      {replies.isLoading && !preview && <LoadingStatus label="Loading replies" className="py-3" />}
      <MoreIssueItems section={{ hasNext: replies.hasNextPage, error: replies.isError, loading: replies.isFetching,
        load: () => { if (replies.isError && !replies.isFetchNextPageError) void replies.refetch(); else void replies.fetchNextPage(); } }}
        label="Load older replies" />
      {(rows.length > 0 || preview) && <ul className="grid gap-3 py-1">
        {rows.map((reply) => <li key={reply.id} className="min-w-0">{renderEntry(reply)}</li>)}
        {preview && <li key={preview.item.id} className="min-w-0">{renderEntry(preview.item, !preview.saved)}</li>}
      </ul>}
    </div>
  </article>;
}

export function IssueComments({ data, issue, viewerName, now, readOnly, active }: {
  data: ProjectData; issue: IssueDetails; viewerName: string; now: number; readOnly: boolean; active: boolean;
}) {
  const client = useQueryClient();
  const options = issueDetailsQuery(data, issue.number);
  const endpoint = `/api/projects/${data.project.id}/issues/${issue.id}/comments`;
  const [draft, setDraft] = useState("");
  const [pendingPost, setPendingPost] = useState<PendingPost>();
  const [edit, setEdit] = useState<{ id: string; original: string; body: string }>();
  const [deleting, setDeleting] = useState<CommentTarget>();
  const deleteCancel = useRef<HTMLButtonElement>(null);
  const section = useIssueSection(data, issue, "comments", issue.comments);
  const replyKey = (parentId: string) => [...options.queryKey, "replies", parentId] as const;
  const { mutate, mutateAsync, isPending, variables, error, reset } = useMutation({
    onMutate: (change: Change) => {
      if (change.kind !== "post") return;
      setPendingPost({ saved: false, item: {
        id: crypto.randomUUID(), authorId: data.userId, author: viewerName, body: change.body,
        createdAt: new Date(), parentId: change.parentId ?? null, deletedAt: null, replyCount: 0,
      } });
      if (!change.parentId) setDraft("");
    },
    mutationFn: async (change: Change) => {
      if (change.kind === "post") {
        const { comment } = await apiRequest<{ comment: Comment }>(endpoint, { method: "POST", json: { body: change.body, parentId: change.parentId } });
        return { kind: "post" as const, comment, parentId: change.parentId };
      }
      const path = endpoint + "/" + change.id;
      if (change.kind === "edit") {
        const { body } = await apiRequest<{ body: string }>(path, {
          method: "PATCH", json: { body: change.body, expectedBody: change.expectedBody },
        });
        return { kind: "edit" as const, id: change.id, body, parentId: change.parentId };
      }
      const { deletedAt } = await apiRequest<{ deletedAt?: Comment["deletedAt"] }>(path, { method: "DELETE" });
      return { kind: "delete" as const, id: change.id, deletedAt, parentId: change.parentId };
    },
    onSuccess: async (change) => {
      await client.cancelQueries({ queryKey: options.queryKey, exact: true });
      if (change.kind === "post" && change.parentId) {
        const key = replyKey(change.parentId);
        await client.cancelQueries({ queryKey: key, exact: true });
        const parent = section.rows.find(({ id }) => id === change.parentId);
        client.setQueryData<InfiniteData<ReplyPage, number>>(key, (current) => {
          if (!current?.pages.length) return parent?.replyCount === 0
            ? { pages: [{ rows: [change.comment], hasNext: false }], pageParams: [1] } : current;
          if (current.pages.some(({ rows }) => rows.some(({ id }) => id === change.comment.id))) return current;
          const [first, ...rest] = current.pages;
          return { ...current, pages: [{ ...first, rows: [change.comment, ...first.rows] }, ...rest] };
        });
      }
      const cached = client.getQueryData(options.queryKey);
      const rootRemoved = change.kind === "delete" && !change.parentId && !change.deletedAt;
      const removedPlaceholder = change.kind === "delete" && change.parentId &&
        section.rows.some((item) => item.id === change.parentId && item.deletedAt && item.replyCount === 1);
      client.setQueryData(options.queryKey, (current) => {
        if (!current) return current;
        const comments = change.parentId
          ? current.comments.map((item) => item.id === change.parentId ? {
            ...item, replyCount: Math.max(0, item.replyCount + (change.kind === "post" ? 1 : change.kind === "delete" ? -1 : 0)),
          } : item)
          : change.kind === "post"
          ? [change.comment, ...current.comments.filter(({ id }) => id !== change.comment.id)].slice(0, issueSectionPageSize)
          : change.kind === "edit"
            ? current.comments.map((item) => item.id === change.id ? { ...item, body: change.body } : item)
            : change.deletedAt
              ? current.comments.map((item) => item.id === change.id ? { ...item, body: "", author: null, authorId: null, deletedAt: change.deletedAt ?? null } : item)
              : current.comments.filter(({ id }) => id !== change.id);
        const more = change.kind === "post" && !change.parentId && current.comments.length >= issueSectionPageSize
          ? { ...current.more, comments: true } : current.more;
        return { ...current, comments, more };
      });
      if (change.kind === "post") setPendingPost(change.parentId ? { item: change.comment, saved: true } : undefined);
      if (change.kind === "edit") setEdit(undefined);
      if (change.kind === "delete") setDeleting(undefined);
      if ((rootRemoved && cached?.more.comments) || removedPlaceholder) await client.invalidateQueries({ queryKey: options.queryKey, exact: true });
      if (change.parentId && !removedPlaceholder) await client.invalidateQueries({ queryKey: replyKey(change.parentId), exact: true });
      if (!change.parentId || !cached?.comments.some(({ id }) => id === change.parentId) || removedPlaceholder) {
        const refresh = client.invalidateQueries({ queryKey: section.queryKey });
        if (change.kind === "post" && change.parentId) await refresh;
      }
    },
    onError: (_error, change) => {
      if (change.kind === "post" && !change.parentId) setDraft(change.body);
      if (change.kind !== "post") void client.invalidateQueries({ queryKey: options.queryKey });
    },
    onSettled: (_result, _error, change) => { if (change.kind === "post") setPendingPost(undefined); },
  });
  const message = error && <p role="alert" className="text-xs text-destructive">{errorMessage(error)}</p>;

  function renderEntry(item: Comment, preview = false) {
    if (item.deletedAt) return <p className="pl-[2.125rem] text-sm text-muted-foreground">Comment deleted</p>;
    const author = item.author ?? "Former member";
    return <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5">
      <div className="row-span-2 flex pt-0.5"><Assignee name={author} decorative /></div>
      <header className="flex min-h-7 min-w-0 items-center gap-2">
        <span className="min-w-0 truncate text-sm font-medium">{author}</span>
        <ActivityTime value={item.createdAt} now={now} className="shrink-0 text-xs text-muted-foreground" />
        {!preview && !readOnly && item.authorId === data.userId && <div className="ml-auto flex items-center gap-1">
          <ActionTooltip label="Edit" render={<Button type="button" variant="ghost" size="icon-sm"
            aria-label={item.parentId ? "Edit reply" : "Edit comment"} className="text-muted-foreground" disabled={isPending || Boolean(edit)}
            onClick={() => { reset(); setEdit({ id: item.id, original: item.body, body: item.body }); }}>
            <IconPencil className="size-3.5" aria-hidden />
          </Button>} />
          <ActionTooltip label="Delete" render={<Button type="button" variant="ghost" size="icon-sm"
            aria-label={item.parentId ? "Delete reply" : "Delete comment"} className="text-muted-foreground hover:text-destructive" disabled={isPending || Boolean(edit)}
            onClick={() => { reset(); setDeleting({ id: item.id, parentId: item.parentId }); }}>
            <IconTrash className="size-3.5" aria-hidden />
          </Button>} />
        </div>}
      </header>
      {edit?.id === item.id && !readOnly ? <Form className="grid gap-2" onSubmit={(event) => {
        event.preventDefault();
        const body = edit.body.trim();
        if (body && body !== edit.original && !isPending) mutate({ kind: "edit", id: edit.id, parentId: item.parentId, body, expectedBody: edit.original });
      }}>
        <RichTextInput autoFocus label="Edit comment" value={edit.body} maxLength={commentLimit} disabled={isPending}
          elementClassName="min-h-9 max-h-48 overflow-y-auto rounded-md bg-background px-2.5 py-1.5 text-[0.9375rem]"
          onChange={(body) => setEdit({ ...edit, body })} />
        {variables?.kind === "edit" && message}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={isPending} onClick={() => { reset(); setEdit(undefined); }}>Cancel</Button>
          <Button type="submit" size="sm" disabled={isPending || !edit.body.trim() || edit.body.trim() === edit.original}
            aria-busy={isPending && variables?.kind === "edit"}>Save changes</Button>
        </div>
      </Form> : <RichText value={item.body} className="min-w-0 wrap-break-word text-[0.9375rem] leading-6" />}
    </div>;
  }

  return <div hidden={!active} className={active ? "grid gap-5" : "hidden"}>
    {!readOnly && <Form aria-busy={Boolean(pendingPost && !pendingPost.item.parentId)} onSubmit={(event) => {
      event.preventDefault();
      const body = draft.trim();
      if (body && !isPending) mutate({ kind: "post", body });
    }} className="flex min-w-0 items-start gap-2.5 rounded-lg border bg-card p-2 shadow-xs focus-within:border-ring/50">
      <div className="flex pt-1"><Assignee name={viewerName} decorative /></div>
      <RichTextInput label="Write a comment" placeholder="Leave a comment…" maxLength={commentLimit}
        value={draft} disabled={isPending} onChange={(value) => { setDraft(value); if (error) reset(); }}
        className="flex-1" elementClassName="min-h-8 max-h-36 overflow-y-auto py-1.5 text-[0.9375rem]" />
      <PostButton label="Post comment" disabled={isPending || !draft.trim()} />
    </Form>}
    {variables?.kind === "post" && !variables.parentId && message}
    {pendingPost && !pendingPost.item.parentId && <article>{renderEntry(pendingPost.item, true)}</article>}
    {section.rows.map((item) => <CommentThread key={item.id} item={item} endpoint={endpoint} queryKey={replyKey(item.id)} viewerName={viewerName} readOnly={readOnly}
      pending={isPending} pendingReply={pendingPost?.item.parentId === item.id ? pendingPost : undefined}
      renderEntry={renderEntry} postReply={(body) => mutateAsync({ kind: "post", body, parentId: item.id })}
      message={variables?.kind === "post" && variables.parentId === item.id ? message : undefined} />)}
    <MoreIssueItems section={section} label="Load older comments" />
    {readOnly && !section.rows.length && <p className="text-sm text-muted-foreground">No comments yet.</p>}
    {deleting && <Dialog open onOpenChange={(open) => { if (!open && !isPending) { reset(); setDeleting(undefined); } }}>
      <DialogContent initialFocus={deleteCancel} showCloseButton={!isPending}>
        <DialogHeader><DialogTitle>Delete comment?</DialogTitle><DialogDescription>The comment text will be deleted. Any replies will stay in the thread.</DialogDescription></DialogHeader>
        {variables?.kind === "delete" && message}
        <DialogFooter>
          <Button ref={deleteCancel} variant="outline" size="sm" disabled={isPending} onClick={() => { reset(); setDeleting(undefined); }}>Cancel</Button>
          <Button variant="destructive" size="sm" disabled={isPending} aria-busy={isPending && variables?.kind === "delete"}
            onClick={() => mutate({ kind: "delete", ...deleting })}>Delete comment</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>}
  </div>;
}
