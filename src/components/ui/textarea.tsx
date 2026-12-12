import * as React from "react"
import { cn } from "cn"
import { fieldSurface, fieldTextSize } from "@/components/ui/field-style"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        fieldSurface, fieldTextSize,
        "flex field-sizing-content min-h-20 w-full resize-y px-2.5 py-2 leading-relaxed placeholder:text-muted-foreground disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
