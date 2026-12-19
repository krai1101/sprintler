"use client";

import { Popover } from "@base-ui/react/popover";
import { IconCalendar, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { useId, useRef, useState } from "react";
import { DayPicker } from "react-day-picker";
import { Button, buttonVariants } from "./button";
import { Input } from "./input";

export function dateFieldValue(date: Date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return [year, month, day].join("-");
}

function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + "T12:00:00");
  return date.getFullYear() > 0 && dateFieldValue(date) === value ? date : undefined;
}

const navigationButton = buttonVariants({ variant: "ghost", size: "icon-xs" });
const calendarClasses = {
  root: "relative",
  month_caption: "flex h-7 items-center px-1 pr-16 text-sm font-medium",
  nav: "absolute top-0 right-0 flex items-center gap-1",
  button_previous: navigationButton,
  button_next: navigationButton,
  month_grid: "mt-1 w-full table-fixed border-separate text-center",
  weekday: "h-7 text-xs font-normal text-muted-foreground",
  day_button: "mx-auto grid size-7 place-items-center rounded-md border border-transparent text-sm tabular-nums outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
  outside: "text-muted-foreground/65",
  today: "[&_button]:border-ring/55",
  selected: "[&_button]:border-action [&_button]:bg-action [&_button]:text-action-foreground [&_button:hover]:bg-action-hover",
};

export function DateField({ name, label, defaultValue = "", required = false }: {
  name: string;
  label: string;
  defaultValue?: string;
  required?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const selected = parseDate(value);

  function choose(date?: Date) {
    input.current?.setCustomValidity("");
    setValue(date ? dateFieldValue(date) : "");
    setOpen(false);
  }

  return <div className="grid min-w-0 gap-1.5 text-sm font-medium">
    <label htmlFor={id}>{label}</label>
    <span id={id + "-format"} className="sr-only">Use year, month, and day in YYYY-MM-DD format.</span>
    <Popover.Root open={open} onOpenChange={setOpen}>
      <div className="relative">
        <Input ref={input} id={id} name={name} value={value} required={required} placeholder="YYYY-MM-DD"
          aria-describedby={id + "-format"} autoComplete="off" maxLength={10} className="pr-9 font-normal tabular-nums"
          onChange={({ currentTarget }) => {
            const next = currentTarget.value;
            currentTarget.setCustomValidity(next && !parseDate(next) ? "Enter a valid " + label.toLowerCase() + " in YYYY-MM-DD format." : "");
            setValue(next);
          }} />
        <Popover.Trigger render={<Button type="button" variant="ghost" size="icon-xs"
          aria-label={"Choose " + label.toLowerCase()} className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground" />}>
          <IconCalendar className="size-3.5" aria-hidden />
        </Popover.Trigger>
      </div>
      <Popover.Portal>
        <Popover.Positioner align="end" sideOffset={8} className="z-[60]">
          <Popover.Popup aria-label={label + " calendar"} initialFocus={false}
            className="w-64 max-w-(--available-width) max-h-(--available-height) overflow-y-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-md outline-none">
            <DayPicker mode="single" required defaultMonth={selected} selected={selected} onSelect={choose} autoFocus showOutsideDays fixedWeeks
              classNames={calendarClasses}
              components={{ Chevron: ({ orientation, className }) => orientation === "left"
                ? <IconChevronLeft className={className} aria-hidden />
                : <IconChevronRight className={className} aria-hidden /> }} />
            <div className="mt-1 flex justify-between gap-1 border-t pt-1">
              {!required && <Button type="button" size="xs" variant="ghost" disabled={!value} onClick={() => choose()}>Clear</Button>}
              <Button type="button" size="xs" variant="ghost" className="ml-auto" onClick={() => choose(new Date())}>Today</Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  </div>;
}
