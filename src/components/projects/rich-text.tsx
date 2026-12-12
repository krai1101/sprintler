import type { JSONContent } from "@tiptap/react";
import { Fragment, type ReactNode } from "react";
import { readRichText, richTextLink } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

export const richTextStyle = "min-w-0 wrap-break-word [&_p]:whitespace-pre-wrap [&_p+p]:mt-2 [&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_h1,&_h2,&_h3]:my-2 [&_h1,&_h2,&_h3]:font-semibold [&_ul]:my-1 [&_ul]:list-disc [&_ol]:my-1 [&_ol]:list-decimal [&_ol,&_ul]:pl-5 [&_li]:my-0.5 [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1 [&_code]:text-[0.9em] [&_pre]:my-2 [&_pre]:overflow-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-2 [&_pre_code]:px-0 [&_mark]:rounded-sm [&_mark]:bg-amber-200 [&_mark]:text-slate-950";

function renderNode(node: JSONContent): ReactNode {
  const content = node.content?.map((child, index) => <Fragment key={index}>{renderNode(child)}</Fragment>);
  switch (node.type) {
    case "text":
      return node.marks?.reduce<ReactNode>((text, mark) => {
        switch (mark.type) {
          case "bold": return <strong>{text}</strong>;
          case "italic": return <em>{text}</em>;
          case "strike": return <s>{text}</s>;
          case "underline": return <u>{text}</u>;
          case "code": return <code>{text}</code>;
          case "highlight": return <mark>{text}</mark>;
          case "link": {
            const href = richTextLink(mark.attrs?.href);
            return href ? <a href={href} target="_blank" rel="noopener noreferrer">{text}</a> : text;
          }
          default: return text;
        }
      }, node.text) ?? node.text;
    case "paragraph": return <p>{content?.length ? content : <br />}</p>;
    case "heading": {
      const Heading = node.attrs?.level === 1 ? "h1" : node.attrs?.level === 2 ? "h2" : "h3";
      return <Heading>{content}</Heading>;
    }
    case "hardBreak": return <br />;
    case "bulletList": return <ul>{content}</ul>;
    case "orderedList": return <ol start={Number.isSafeInteger(node.attrs?.start) ? node.attrs?.start : undefined}>{content}</ol>;
    case "listItem": return <li>{content}</li>;
    case "blockquote": return <blockquote>{content}</blockquote>;
    case "codeBlock": return <pre><code>{content}</code></pre>;
    case "horizontalRule": return <hr />;
    default: return content;
  }
}

export function RichText({ value, className }: { value: string; className?: string }) {
  const doc = readRichText(value);
  return doc ? <div className={cn(richTextStyle, className)}>{renderNode(doc)}</div>
    : <p className={cn("whitespace-pre-wrap wrap-break-word", className)}>{value}</p>;
}
