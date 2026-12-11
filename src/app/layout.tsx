import type { Metadata } from "next";
import { AppQueryProvider } from "@/components/query-provider";
import { AppTheme } from "@/components/theme";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sprintler",
  description: "Issue tracking and sprint planning for software teams.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className="font-sans">
      <body>
        <AppTheme><AppQueryProvider><TooltipProvider>{children}</TooltipProvider></AppQueryProvider></AppTheme>
      </body>
    </html>
  );
}
