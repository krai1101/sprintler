"use client";

import { useSyncExternalStore } from "react";

const interval = 15_000;
const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "always" });
const units = [
  ["year", 365 * 24 * 60], ["month", 30 * 24 * 60], ["week", 7 * 24 * 60],
  ["day", 24 * 60], ["hour", 60], ["minute", 1],
] as const;

function subscribe(callback: () => void) {
  const timer = window.setInterval(callback, interval);
  return () => window.clearInterval(timer);
}

function readTime() {
  return Math.floor(Date.now() / interval) * interval;
}

export function useActivityTime(initialTime: number) {
  return useSyncExternalStore(subscribe, readTime, () => initialTime);
}

export function ActivityTime({ value, now, className }: { value: string | Date; now: number; className?: string }) {
  const date = new Date(value);
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  const unit = units.find(([, size]) => minutes >= size);
  const label = unit ? relativeTime.format(-Math.floor(minutes / unit[1]), unit[0]) : "just now";
  return <time dateTime={date.toISOString()} className={className}>{label}</time>;
}
