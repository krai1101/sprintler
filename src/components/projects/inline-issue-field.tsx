"use client";

import { IconPencil } from "@tabler/icons-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { errorMessage } from "@/lib/http";
import { descriptionLimit, readRichText } from "@/lib/rich-text";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/tooltip";
import { RichText } from "./rich-text";
import { RichTextInput } from "./rich-text-input";

const fieldSurface = "-mx-1 block w-[calc(100%+0.5rem)] rounded-md px-1";
const descriptionPlaceholder = "Add description…";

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

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (event.nativeEvent.isComposing || saving) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setEdit(undefined);
      setError("");
      requestAnimationFrame(() => trigger.current?.focus());
    } else if (event.key === "Enter" && (!multiline || event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      void finish(true);
    }
  }

  function beginEdit() {
    setEdit({ original: value, draft: value });
  }

  const errorMessageNode = error && <span id={errorId} role="alert" className="mt-1 block text-xs font-normal tracking-normal text-destructive">{error}</span>;
  const editorClass = cn(fieldSurface, "bg-transparent text-left outline-none [font:inherit] [letter-spacing:inherit]");
  if (!edit && multiline && readRichText(value)) {
    return <div className="group/description relative min-w-0 pr-8">
      <div onClick={(event) => {
        if (!disabled && !(event.target instanceof Element && event.target.closest("a")) && window.getSelection()?.isCollapsed) beginEdit();
      }}>
        <RichText value={value} />
      </div>
      <ActionTooltip label="Edit description" render={<Button ref={trigger} type="button" variant="ghost" size="icon-xs" aria-label="Edit description" disabled={disabled}
        className="absolute top-0 right-0 text-muted-foreground" onClick={beginEdit}><IconPencil className="size-3.5" aria-hidden /></Button>} />
    </div>;
  }
  if (!edit) return <button type="button" ref={trigger} disabled={disabled}
    className={cn(fieldSurface, "wrap-break-word text-left outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
      multiline && "whitespace-pre-wrap py-1",
      !value && "text-muted-foreground")}
    onClick={beginEdit}>{value || descriptionPlaceholder}</button>;

  if (multiline) return <>
    <RichTextInput label={label} value={edit.draft} placeholder={descriptionPlaceholder} disabled={saving} autoFocus maxLength={descriptionLimit}
      elementClassName={cn(editorClass, "min-h-6 py-1")}
      onChange={(draft) => { setEdit({ ...edit, draft }); setError(""); }}
      onBlur={() => { void finish(); }} onKeyDown={handleKey} />
    {errorMessageNode}
  </>;

  return <>
    <textarea
      aria-label={label}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? errorId : undefined}
      aria-busy={saving}
      autoFocus
      readOnly={saving}
      rows={1}
      enterKeyHint="done"
      maxLength={200}
      value={edit.draft}
      onChange={(event) => {
        const draft = event.target.value;
        setEdit({ ...edit, draft: draft.replace(/[\r\n]+/g, " ") });
        setError("");
      }}
      onBlur={() => { void finish(); }}
      onKeyDown={handleKey}
      className={cn(editorClass, "field-sizing-content resize-none wrap-break-word border-0")}
    />
    {errorMessageNode}
  </>;
}
