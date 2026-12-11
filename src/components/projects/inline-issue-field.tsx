"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { errorMessage } from "@/lib/http";
import { cn } from "@/lib/utils";

const fieldSurface = "-mx-1 block w-[calc(100%+0.5rem)] rounded-md px-1";

export function InlineIssueField({ label, value, multiline = false, disabled, onSave }: {
  label: string;
  value: string;
  multiline?: boolean;
  disabled: boolean;
  onSave: (next: string, expected: string) => Promise<void>;
}) {
  const [edit, setEdit] = useState<{ original: string; draft: string }>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const errorId = useId();

  async function finish(restoreFocus = false) {
    if (!edit || submitting.current) return;
    const next = edit.draft.trim();
    if (!multiline && !next) {
      setError("Enter an issue title.");
      return;
    }
    if (edit.draft !== edit.original && next !== edit.original) {
      submitting.current = true;
      setSaving(true);
      setError("");
      try {
        await onSave(next, edit.original);
      } catch (error) {
        setError(errorMessage(error));
        return;
      } finally {
        setSaving(false);
        submitting.current = false;
      }
    }
    setEdit(undefined);
    setError("");
    if (restoreFocus) requestAnimationFrame(() => trigger.current?.focus());
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || saving) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setEdit(undefined);
      setError("");
      requestAnimationFrame(() => trigger.current?.focus());
    } else if (event.key === "Enter" && (!multiline || event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void finish(true);
    }
  }

  if (!edit) return <button type="button" ref={trigger} disabled={disabled} title={"Edit " + label.toLowerCase()}
    className={cn(fieldSurface, "wrap-break-word text-left outline-offset-2 transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring disabled:hover:bg-transparent",
      multiline && "whitespace-pre-wrap py-1",
      !value && "text-muted-foreground")}
    onClick={() => setEdit({ original: value, draft: value })}>{value || "Add a description…"}</button>;

  return <>
    <textarea
      aria-label={label}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? errorId : undefined}
      aria-busy={saving}
      autoFocus
      readOnly={saving}
      rows={1}
      enterKeyHint={multiline ? undefined : "done"}
      maxLength={multiline ? 12000 : 200}
      value={edit.draft}
      onChange={(event) => {
        const draft = event.target.value;
        setEdit({ ...edit, draft: multiline ? draft : draft.replace(/[\r\n]+/g, " ") });
        setError("");
      }}
      onBlur={() => { void finish(); }}
      onKeyDown={handleKey}
      className={cn(fieldSurface, "field-sizing-content resize-none wrap-break-word border-0 bg-transparent text-left outline-none [font:inherit] [letter-spacing:inherit]",
        multiline && "py-1")}
    />
    {error && <span id={errorId} role="alert" className="mt-1 block text-xs font-normal tracking-normal text-destructive">{error}</span>}
  </>;
}
