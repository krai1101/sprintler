"use client";

import { IconBold, IconCode, IconHeading, IconHighlight, IconItalic, IconLink, IconList, IconListNumbers, IconStrikethrough } from "@tabler/icons-react";
import { EditorContent, Extension, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { Plugin } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import { useEffect, useId, useRef, useState, type FocusEventHandler, type KeyboardEventHandler } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/spinner";
import { editableRichText, richTextLink, richTextWithinLimit, writeRichText } from "@/lib/rich-text";
import { cn } from "@/lib/utils";
import { richTextStyle } from "./rich-text";

const formatting = [
  { label: "Heading", node: "heading", icon: IconHeading, apply: (editor: Editor) => editor.chain().focus().toggleHeading({ level: 2 }).run() },
  { label: "Bulleted list", node: "bulletList", icon: IconList, apply: (editor: Editor) => editor.chain().focus().toggleBulletList().run() },
  { label: "Numbered list", node: "orderedList", icon: IconListNumbers, apply: (editor: Editor) => editor.chain().focus().toggleOrderedList().run() },
  { label: "Bold", node: "bold", icon: IconBold, apply: (editor: Editor) => editor.chain().focus().toggleBold().run() },
  { label: "Italic", node: "italic", icon: IconItalic, apply: (editor: Editor) => editor.chain().focus().toggleItalic().run() },
  { label: "Strikethrough", node: "strike", icon: IconStrikethrough, apply: (editor: Editor) => editor.chain().focus().toggleStrike().run() },
  { label: "Inline code", node: "code", icon: IconCode, apply: (editor: Editor) => editor.chain().focus().toggleCode().run() },
  { label: "Highlight", node: "highlight", icon: IconHighlight, apply: (editor: Editor) => editor.chain().focus().toggleHighlight().run() },
] as const;

function FormattingToolbar({ editor }: { editor: Editor }) {
  const key = useId();
  const [link, setLink] = useState<string>();
  const [linkError, setLinkError] = useState(false);
  const active = useEditorState({
    editor,
    selector: ({ editor }) => [...formatting.map(({ node }) => editor.isActive(node)), editor.isActive("link")],
  });

  function closeLink() {
    editor.commands.focus();
    setLink(undefined);
    setLinkError(false);
  }

  function saveLink() {
    const href = richTextLink(link?.trim());
    if (!href) {
      setLinkError(true);
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    closeLink();
  }

  return <BubbleMenu editor={editor} pluginKey={key} updateDelay={0} options={{ placement: "top", offset: 8, flip: true, shift: true }}>
    <div role="group" aria-label="Text formatting"
      className="relative z-50 flex max-w-[min(25rem,calc(100vw-2rem))] flex-wrap items-center gap-1 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-md">
      {formatting.map(({ label, apply, icon: Icon }, index) => (
        <Button key={label} type="button" variant="ghost" size="icon-sm" aria-label={label} aria-pressed={active[index]}
          className="rounded-md aria-pressed:bg-accent"
          onMouseDown={(event) => event.preventDefault()} onClick={() => apply(editor)}>
          <Icon aria-hidden className="size-4" />
        </Button>
      ))}
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Link" aria-pressed={active[formatting.length]} aria-expanded={link !== undefined}
        className="rounded-md aria-pressed:bg-accent" onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (link !== undefined) closeLink();
          else setLink(editor.getAttributes("link").href ?? "");
        }}>
        <IconLink aria-hidden className="size-4" />
      </Button>
      {link !== undefined && <div className="flex basis-full flex-wrap items-center gap-1.5 p-1">
        <Input autoFocus inputMode="url" aria-label="Link URL" aria-invalid={linkError} placeholder="https://example.com" value={link}
          className="min-w-24 flex-1" onChange={(event) => { setLink(event.target.value); setLinkError(false); }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              if (event.key === "Enter") saveLink();
              else closeLink();
            }
          }} />
        <Button type="button" variant="outline" size="sm" onClick={saveLink}>Apply</Button>
        {active[formatting.length] && <Button type="button" variant="ghost" size="sm" onClick={() => {
          editor.chain().focus().extendMarkRange("link").unsetLink().run();
          closeLink();
        }}>Remove</Button>}
        {linkError && <p role="alert" className="basis-full text-xs text-destructive">Enter a valid web or email link.</p>}
      </div>}
    </div>
  </BubbleMenu>;
}

export function RichTextEditor({ label, name, value, onChange, maxLength, placeholder, autoFocus, disabled, className, elementClassName, onBlur, onKeyDown }: {
  label: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
  elementClassName?: string;
  onBlur?: FocusEventHandler<HTMLDivElement>;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
}) {
  const lastValue = useRef(value);
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    autofocus: autoFocus ? "end" : false,
    editable: !disabled,
    content: editableRichText(value),
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: (url) => Boolean(richTextLink(url)) },
      }),
      Highlight,
      Extension.create({
        name: "textLimit",
        addProseMirrorPlugins() {
          return [new Plugin({
            filterTransaction: (tr) => !tr.docChanged || richTextWithinLimit(writeRichText(tr.doc.toJSON()), maxLength),
          })];
        },
      }),
    ],
    editorProps: { attributes: {
      role: "textbox", "aria-label": label, "aria-multiline": "true",
      class: cn(richTextStyle, "outline-none", elementClassName),
      "data-placeholder": placeholder ?? "",
    } },
    onUpdate: ({ editor }) => {
      const next = writeRichText(editor.getJSON());
      lastValue.current = next;
      onChange(next);
    },
  });

  useEffect(() => {
    if (!editor || lastValue.current === value) return;
    editor.commands.setContent(editableRichText(value), { emitUpdate: false });
    lastValue.current = value;
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);

  return <div className={cn("relative min-w-0", className)} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) onBlur?.(event);
  }} onKeyDownCapture={(event) => {
    if (event.target instanceof Node && editor?.view.dom.contains(event.target)) onKeyDown?.(event);
  }}>
    {name && <input type="hidden" name={name} value={value} />}
    {editor ? <EditorContent editor={editor} className={cn(!value && placeholder &&
      "[&_.tiptap]:before:pointer-events-none [&_.tiptap]:before:absolute [&_.tiptap]:before:text-muted-foreground [&_.tiptap]:before:content-[attr(data-placeholder)]")} /> :
      <LoadingStatus label="Loading text editor" className="min-h-8" />}
    {editor && !disabled && <FormattingToolbar editor={editor} />}
  </div>;
}
