"use client";

import dynamic from "next/dynamic";
import { LoadingStatus } from "@/components/ui/spinner";

export const RichTextInput = dynamic(() => import("./rich-text-editor").then(({ RichTextEditor }) => RichTextEditor), {
  ssr: false,
  loading: () => <LoadingStatus label="Loading text editor" className="min-h-8 flex-1" />,
});
