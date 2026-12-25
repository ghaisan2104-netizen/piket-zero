/** Utilitas waktu berbasis zona waktu organisasi (default Asia/Jakarta). */

export function partsInZone(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hour12: false,
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  const weekdayMap: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour === "24" ? "00" : p.hour}:${p.minute}:${p.second}`,
    weekday: weekdayMap[p.weekday as string],
  };
}

/** "HH:MM[:SS]" -> menit sejak tengah malam */
export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export interface WindowState {
  open: boolean;
  alwaysOpen: boolean;
  minutesUntilOpen: number;
}

export function windowState(
  openTime: string | null,
  closeTime: string | null,
  now: Date,
  timeZone: string,
): WindowState {
  if (!openTime || !closeTime) return { open: true, alwaysOpen: true, minutesUntilOpen: 0 };
  const { time } = partsInZone(now, timeZone);
  const cur = toMinutes(time);
  const o = toMinutes(openTime);
  const c = toMinutes(closeTime);
  const open = cur >= o && cur <= c;
  const minutesUntilOpen = open ? 0 : cur < o ? o - cur : 24 * 60 - cur + o;
  return { open, alwaysOpen: false, minutesUntilOpen };
}

/** Batas awal & akhir hari (format ISO) di zona waktu organisasi. */
export function dayRangeISO(date: string, timeZone: string) {
  const offset = zoneOffset(timeZone, new Date(`${date}T12:00:00Z`));
  return {
    from: new Date(`${date}T00:00:00${offset}`).toISOString(),
    to: new Date(`${date}T23:59:59.999${offset}`).toISOString(),
  };
}

export function monthRangeISO(month: string, timeZone: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    from: dayRangeISO(`${month}-01`, timeZone).from,
    to: dayRangeISO(`${month}-${String(last).padStart(2, "0")}`, timeZone).to,
  };
}

function zoneOffset(timeZone: string, at: Date): string {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = name.match(/GMT([+-]\d{2}):?(\d{2})?/);
  return m ? `${m[1]}:${m[2] ?? "00"}` : "+00:00";
}

export function formatTime(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("id-ID", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function formatDateLong(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}
