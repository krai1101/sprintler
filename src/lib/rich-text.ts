import type { JSONContent } from "@tiptap/react";

const prefix = "sprintler-rich-text:v1\n";
const nodes = new Set(["doc", "paragraph", "heading", "text", "hardBreak", "bulletList", "orderedList", "listItem", "blockquote", "codeBlock", "horizontalRule"]);
const marks = new Set(["bold", "italic", "strike", "underline", "code", "highlight", "link"]);

export const descriptionLimit = 12_000;
export const commentLimit = 4_000;
export const richTextStorageLimit = (textLimit: number) => textLimit * 8;

export function richTextLink(href: unknown) {
  if (typeof href !== "string" || !/^(https?:\/\/|mailto:)/i.test(href) || /[\s\u0000-\u001f]/.test(href)) return undefined;
  try {
    const url = new URL(href);
    return url.protocol === "mailto:" ? href : url.hostname ? href : undefined;
  } catch {
    return undefined;
  }
}

const validHeading = (value: unknown) => value === 1 || value === 2 || value === 3;

function validNode(node: JSONContent | null, depth = 0): boolean {
  if (depth > 24 || !node || !nodes.has(node.type ?? "")) return false;
  if (node.type === "text" && (typeof node.text !== "string" || !node.text)) return false;
  if (node.type === "heading" && !validHeading(node.attrs?.level)) return false;
  if (node.marks !== undefined && (!Array.isArray(node.marks) || !node.marks.every((mark) =>
    mark && marks.has(mark.type) && (mark.type !== "link" || richTextLink(mark.attrs?.href))))) return false;
  return node.content === undefined || (Array.isArray(node.content) && node.content.every((child) => validNode(child, depth + 1)));
}

export function readRichText(value: string): JSONContent | undefined {
  if (!value.startsWith(prefix)) return undefined;
  try {
    const doc: JSONContent = JSON.parse(value.slice(prefix.length));
    if (doc?.type === "doc" && validNode(doc)) return doc;
  } catch {
    return undefined;
  }
}

export function plainRichText(value: string) {
  const doc = readRichText(value);
  return doc ? documentText(doc) : value;
}

function documentText(doc: JSONContent): string {
  if (doc.type === "text") return doc.text ?? "";
  if (doc.type === "hardBreak") return "\n";
  const inline = doc.type === "paragraph" || doc.type === "heading" || doc.type === "codeBlock";
  return doc.content?.map(documentText).join(inline ? "" : "\n") ?? "";
}

export function editableRichText(value: string): JSONContent {
  return readRichText(value) ?? {
    type: "doc",
    content: [{
      type: "paragraph",
      content: value.split(/\r?\n/).flatMap<JSONContent>((line, index) => [
        ...(index > 0 ? [{ type: "hardBreak" }] : []),
        ...(line ? [{ type: "text", text: line }] : []),
      ]),
    }],
  };
}

export function writeRichText(doc: JSONContent) {
  const plain = documentText(doc);
  if (!plain.trim()) return "";
  const formatted = doc.content?.some((block) => block.type !== "paragraph" ||
    block.content?.some((node) => node.marks?.length));
  return formatted ? prefix + JSON.stringify(doc) : plain;
}

export function richTextWithinLimit(value: string, max: number) {
  return value.length <= richTextStorageLimit(max) && plainRichText(value).length <= max;
}
