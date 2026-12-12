const sprintDateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export function formatSprintDates({ startsOn, endsOn }: { startsOn: string | Date | null; endsOn: string | Date | null }) {
  return [startsOn, endsOn].flatMap((day) => day ? [sprintDateFormat.format(new Date(day))] : []).join(" – ");
}
