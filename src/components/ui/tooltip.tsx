"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import type { ComponentProps, ReactElement, ReactNode } from "react";

export function TooltipProvider({ children }: { children: ReactNode }) {
  return <Tooltip.Provider delay={350} closeDelay={100}>{children}</Tooltip.Provider>;
}

export function ActionTooltip({ label, render, side = "bottom" }: {
  label?: string | null; render: ReactElement; side?: ComponentProps<typeof Tooltip.Positioner>["side"];
}) {
  if (!label) return render;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={render} />
      <Tooltip.Portal>
        <Tooltip.Positioner side={side} sideOffset={6} collisionPadding={8} className="z-70">
          <Tooltip.Popup role="tooltip" className="max-w-[min(16rem,var(--available-width))] rounded-md border border-border bg-popover px-2 py-1 text-xs leading-4 text-popover-foreground shadow-sm motion-safe:transition-opacity motion-safe:duration-100 data-starting-style:opacity-0 data-ending-style:opacity-0">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
