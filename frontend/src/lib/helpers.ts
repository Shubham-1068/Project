export function departureOffsetHours(departureUtc: string, baseTimeUtc: string): number {
  const departure = new Date(departureUtc).getTime();
  const base = new Date(baseTimeUtc).getTime();
  return Math.floor((departure - base) / 3_600_000);
}

export function formatTimeUtc(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}
