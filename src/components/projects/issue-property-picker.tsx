"use client";

import { Combobox } from "@base-ui/react/combobox";
import { IconCheck } from "@tabler/icons-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type ComposerOption = { value: string; label: string; icon?: ReactNode; triggerLabel?: string };

export function ComposerPropertyPicker({ label, name, options, defaultValue, value, onChange, disabled, className }: {
  label: string;
  name?: string;
  options: readonly ComposerOption[];
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const selected = (key?: string) => options.find((option) => option.value === key) ?? null;
  return (
    <Combobox.Root items={options} name={name} defaultValue={selected(defaultValue)} disabled={disabled}
      value={value === undefined ? undefined : selected(value)}
      itemToStringLabel={(option) => option.label}
      itemToStringValue={(option) => option.value}
      isItemEqualToValue={(a, b) => a.value === b.value}
      onValueChange={(choice) => { if (choice) onChange?.(choice.value); }} autoHighlight>
      <Combobox.Trigger aria-label={label} render={<Button type="button" variant="outline" size="sm"
        className={cn("h-7 max-w-full gap-1.5 rounded-full px-2 font-normal text-muted-foreground", className)} />}>
        <Combobox.Value>{(choice: ComposerOption | null) => <>
          {choice?.icon && <span aria-hidden className="inline-flex shrink-0">{choice.icon}</span>}
          <span className="truncate">{choice?.triggerLabel ?? choice?.label ?? label}</span>
        </>}</Combobox.Value>
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner className="z-[60]" align="start" sideOffset={5}>
          <Combobox.Popup className="w-60 max-w-(--available-width) overflow-hidden rounded-lg border bg-popover text-sm text-popover-foreground shadow-md">
            <Combobox.Input aria-label={`Search ${label.toLowerCase()}`} placeholder={`Change ${label.toLowerCase()}…`}
              className="h-9 w-full border-b bg-transparent px-3 outline-none placeholder:text-muted-foreground" />
            <Combobox.Empty className="px-3 py-2 text-xs text-muted-foreground empty:hidden">No matches.</Combobox.Empty>
            <Combobox.List className="max-h-[min(14rem,calc(var(--available-height)-2.5rem))] overflow-y-auto p-1 empty:p-0">
              {(option: ComposerOption) => <Combobox.Item key={option.value} value={option}
                className="flex min-h-8 cursor-default items-center gap-2 rounded-md px-2 outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground">
                {option.icon && <span aria-hidden className="inline-flex shrink-0">{option.icon}</span>}
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                <Combobox.ItemIndicator><IconCheck aria-hidden className="size-4 text-muted-foreground" /></Combobox.ItemIndicator>
              </Combobox.Item>}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

export function IssuePropertyPicker<Value extends string>({ label, value, options, onChange, disabled, className, children }: {
  label: string;
  value: Value;
  options: readonly { value: Value; label: string; icon?: ReactNode; detail?: string }[];
  onChange: (value: Value) => Promise<unknown>;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [saving, setSaving] = useState(false);

  async function select(next: Value) {
    if (next === value || saving) return;
    setSaving(true);
    try {
      await onChange(next);
    } finally {
      setSaving(false);
    }
  }

  return (
    <DropdownMenu modal={false}>
      <ActionTooltip label={label} render={
        <DropdownMenuTrigger render={<Button variant="ghost" size="sm" disabled={disabled || saving} aria-label={label}
          className={cn(className, saving && !disabled && "disabled:opacity-100")} />}>
          {children}
        </DropdownMenuTrigger>
      } />
      <DropdownMenuContent className="max-h-[min(16rem,var(--available-height))] w-max max-w-[min(22rem,var(--available-width))] min-w-[min(12rem,var(--available-width))] overflow-y-auto" align="start">
        <DropdownMenuRadioGroup value={value} onValueChange={(value) => {
          const option = options.find((item) => item.value === value);
          if (option) void select(option.value);
        }}>
          {options.map((item) => <DropdownMenuRadioItem key={item.value} value={item.value} label={item.label} className="min-h-8 gap-2 pl-2" closeOnClick>
            {item.icon}
            {item.detail ? <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 wrap-break-word">
              <span>{item.label}</span><span className="text-xs text-muted-foreground">{item.detail}</span>
            </span> : item.label}
          </DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
