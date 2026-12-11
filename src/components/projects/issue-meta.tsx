import {
  IconAlertSquareFilled, IconAlertTriangle, IconArchive, IconArrowUp, IconBolt, IconBook, IconBookmark, IconBox, IconBug,
  IconCalendar, IconChartBar, IconChecklist, IconCircle, IconCircleCheck, IconCircleDot, IconCircleFilled, IconClock, IconCloud,
  IconCode, IconDatabase, IconDeviceMobile, IconDiamondFilled, IconDots, IconDownload, IconFile, IconFlag, IconFlask, IconFolder,
  IconGitBranch, IconGitPullRequest, IconHeart, IconHelpCircle, IconLock, IconMessage, IconNote, IconPalette,
  IconPhoto, IconPin, IconPlug, IconRefresh, IconRocket, IconSearch, IconServer, IconSettings, IconShield,
  IconSparkles, IconSquareCheck, IconSquareFilled, IconSquares, IconStar, IconTerminal2, IconTestPipe, IconTool, IconTriangleFilled, IconUpload,
  IconUser, IconUsers, IconWifi, IconWorld,
} from "@tabler/icons-react";
import { issueTypeLabels, priorities, priorityLabels } from "@/lib/project-types";
import { starterIssueTypeAppearance, type CustomIssueType, type IssueType, type IssueTypeDefinition, type IssueTypeIcon } from "@/lib/issue-catalog";
import { cn } from "@/lib/utils";
import type { ProjectData } from "./types";

const customIcons = {
  "arrow-up": IconArrowUp,
  "circle-filled": IconCircleFilled, "square-filled": IconSquareFilled,
  "diamond-filled": IconDiamondFilled, "triangle-filled": IconTriangleFilled,
  check: IconSquareCheck, bookmark: IconBookmark, bug: IconBug, bolt: IconBolt, flask: IconFlask,
  shield: IconShield, flag: IconFlag, rocket: IconRocket, note: IconNote, code: IconCode, tool: IconTool, sparkles: IconSparkles,
  branch: IconGitBranch, squares: IconSquares,
  alert: IconAlertTriangle, archive: IconArchive, book: IconBook, box: IconBox,
  calendar: IconCalendar, chart: IconChartBar, checklist: IconChecklist, clock: IconClock,
  cloud: IconCloud, database: IconDatabase, "device-mobile": IconDeviceMobile, download: IconDownload,
  file: IconFile, folder: IconFolder, "git-pull-request": IconGitPullRequest, globe: IconWorld,
  heart: IconHeart, lock: IconLock, message: IconMessage, palette: IconPalette,
  photo: IconPhoto, pin: IconPin, plug: IconPlug, question: IconHelpCircle,
  refresh: IconRefresh, search: IconSearch, server: IconServer, settings: IconSettings,
  star: IconStar, terminal: IconTerminal2, test: IconTestPipe, upload: IconUpload, users: IconUsers, wifi: IconWifi,
} satisfies Record<IssueTypeIcon, typeof IconSquareCheck>;
const priorityBarCount = { low: 1, medium: 2, high: 3 };
const priorityBarHeights = [6, 10, 14];

export function CustomTypeIcon({ icon, color }: { icon: IssueTypeIcon; color: string }) {
  const Icon = customIcons[icon] ?? IconSquareCheck;
  return <Icon className={cn("shrink-0", icon === "circle-filled" ? "size-2.5" : "size-3.5")} style={{ color }} aria-hidden />;
}

export function IssueKind({ type, custom, label = false, className }: { type: IssueType; custom?: Pick<CustomIssueType, "name" | "color" | "icon"> | null; label?: boolean; className?: string }) {
  const appearance = custom ?? starterIssueTypeAppearance[type];
  const name = custom?.name ?? issueTypeLabels[type];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5", label && "text-xs text-muted-foreground", className)} title={name}>
      <CustomTypeIcon icon={appearance.icon} color={appearance.color} />
      {label ? name : <span className="sr-only">{name}</span>}
    </span>
  );
}

export function issueTypeOptions(types: readonly IssueTypeDefinition[]) {
  return types.map((item) => {
    const sharedName = types.some((other) => other.projectId !== item.projectId && other.name.toLowerCase() === item.name.toLowerCase());
    const scope = sharedName ? (item.projectId ? " · Space" : " · Organization") : "";
    const lifecycle = item.deletedAt ? " (deleted)" : item.archivedAt ? " (archived)" : "";
    return { value: item.id, label: item.name + scope + lifecycle, icon: <IssueKind type={item.baseType} custom={item} /> };
  });
}

export function Priority({ value, decorative = false }: { value: keyof typeof priorityLabels; decorative?: boolean }) {
  const label = value === "none" ? priorityLabels.none : priorityLabels[value] + " priority";
  return (
    <span title={decorative ? undefined : label} aria-hidden={decorative || undefined} className="inline-flex size-3.5 shrink-0 items-center justify-center text-muted-foreground">
      {value === "none" ? <IconDots className="size-3.5" aria-hidden /> : value === "urgent" ?
        <IconAlertSquareFilled className="size-3.5 text-destructive" aria-hidden /> :
        <svg viewBox="0 0 14 14" className="size-3.5" fill="currentColor" aria-hidden="true">
          {priorityBarHeights.map((height, index) => <rect key={height} x={0.5 + index * 5} y={14 - height}
            width={3} height={height} rx={1} opacity={index < priorityBarCount[value] ? 1 : 0.3} />)}
        </svg>}
      {!decorative && <span className="sr-only">{label}</span>}
    </span>
  );
}

export const priorityOptions = priorities.map((value) => ({
  value, label: priorityLabels[value], icon: <Priority value={value} decorative />,
}));

export function IssueStatusMark({ category, name, className }: {
  category?: ProjectData["statuses"][number]["category"]; name: string; className?: string;
}) {
  const Icon = category === "done" ? IconCircleCheck : category === "in_progress" ? IconCircleDot : IconCircle;
  return <span title={name} className={cn("inline-flex items-center", className)}>
    <Icon aria-hidden className={cn("size-3.5", category === "done" ? "text-status-success-foreground" : category === "in_progress" ? "text-status-info-foreground" : "text-muted-foreground")} />
    <span className="sr-only">{name}</span>
  </span>;
}

export function Assignee({ name, label = false, compact = false, decorative = false }: { name?: string | null; label?: boolean; compact?: boolean; decorative?: boolean }) {
  const initials = name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return (
    <span className={cn("inline-flex min-w-0 items-center", compact ? "gap-2 text-(length:--text-compact) text-foreground" : "gap-1.5 text-xs text-muted-foreground")}
      title={decorative ? undefined : name || "Unassigned"} aria-hidden={decorative || undefined}>
      <span className={cn("grid shrink-0 place-items-center rounded-full bg-muted font-medium text-foreground",
        compact ? "size-4 text-[8px]" : "size-6 border text-[10px]")} aria-hidden="true">
        {initials || <IconUser className="size-3.5 text-muted-foreground" />}
      </span>
      {!decorative && (label ? <span className="min-w-0 break-words">{name || "Unassigned"}</span> : <span className="sr-only">{name || "Unassigned"}</span>)}
    </span>
  );
}
