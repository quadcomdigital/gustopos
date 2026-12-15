import type {
  PublicTakeawayPickupConfig,
  PublicTakeawayPickupDay,
  PublicTakeawayPickupSlot,
} from "@gustopos/shared";

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function zonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    second: value("second"),
  };
}

function dateKey(parts: Pick<ZonedParts, "year" | "month" | "day">): string {
  return `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function parseDateKey(value: string): { year: number; month: number; day: number } {
  const [year, month, day] = value.split("-").map(Number);
  return { year, month, day };
}

function addDays(date: string, days: number): string {
  const { year, month, day } = parseDateKey(date);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function weekdayOf(date: string): number {
  const { year, month, day } = parseDateKey(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function parseClock(value: string): { hour: number; minute: number } {
  const [hour, minute] = value.split(":").map(Number);
  return { hour, minute };
}

/** Offset of `timeZone` at `date`, in milliseconds (wall clock minus UTC). */
function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = zonedParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - date.getTime();
}

/**
 * Converts a wall-clock date/time in `timeZone` to a real UTC instant. The
 * second offset pass handles a DST boundary between the naive guess and the
 * adjusted instant.
 */
export function zonedDateTimeToUtc(date: string, clock: string, timeZone: string): Date {
  const { year, month, day } = parseDateKey(date);
  const { hour, minute } = parseClock(clock);
  const naive = Date.UTC(year, month - 1, day, hour, minute, 0);
  const firstOffset = timeZoneOffsetMs(new Date(naive), timeZone);
  const first = new Date(naive - firstOffset);
  const secondOffset = timeZoneOffsetMs(first, timeZone);
  return new Date(naive - secondOffset);
}

function slotFor(date: Date, serviceDate: string, timeZone: string): PublicTakeawayPickupSlot {
  const parts = zonedParts(date, timeZone);
  return {
    iso: date.toISOString(),
    time: `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`,
    nextDay: dateKey(parts) !== serviceDate,
  };
}

/**
 * Builds service days and slots. A day opens at its local `open` time and may
 * close after midnight; slots after 00:00 stay attached to the service date
 * that started the previous evening.
 */
export function generatePickupDays(
  config: PublicTakeawayPickupConfig,
  now: Date = new Date(),
  options: { includePreviousServiceDay?: boolean } = {},
): PublicTakeawayPickupDay[] {
  if (!config.enabled) return [];

  const timeZone = config.timezone || "Europe/Rome";
  const today = dateKey(zonedParts(now, timeZone));
  const closedDates = new Set(config.closedDates);
  const earliest = new Date(now.getTime() + config.leadMinutes * 60_000);
  const days: PublicTakeawayPickupDay[] = [];
  const firstOffset = options.includePreviousServiceDay ? -1 : 0;

  for (let offset = firstOffset; offset < config.maxDaysAhead; offset += 1) {
    const serviceDate = addDays(today, offset);
    const weekday = weekdayOf(serviceDate);
    const serviceDay = config.weekly.find((entry) => entry.weekday === weekday);
    const closed = !serviceDay || serviceDay.closed || closedDates.has(serviceDate);

    if (closed) {
      // Do not show a past service day just because it is closed.
      if (offset >= 0) days.push({ date: serviceDate, weekday, closed: true, slots: [] });
      continue;
    }

    const open = parseClock(serviceDay.open);
    const close = parseClock(serviceDay.close);
    const start = zonedDateTimeToUtc(serviceDate, serviceDay.open, timeZone);
    const crossesMidnight =
      close.hour < open.hour || (close.hour === open.hour && close.minute <= open.minute);
    const closeDate = crossesMidnight ? addDays(serviceDate, 1) : serviceDate;
    const end = zonedDateTimeToUtc(closeDate, serviceDay.close, timeZone);
    const lastStart = new Date(
      end.getTime() - config.lastSlotBeforeCloseMinutes * 60_000,
    );

    const slots: PublicTakeawayPickupSlot[] = [];
    for (
      let cursor = start.getTime();
      cursor <= lastStart.getTime();
      cursor += config.slotMinutes * 60_000
    ) {
      const instant = new Date(cursor);
      if (instant < earliest) continue;
      slots.push(slotFor(instant, serviceDate, timeZone));
    }

    if (offset < 0 && slots.length === 0) continue;
    days.push({ date: serviceDate, weekday, closed: false, slots });
  }

  return days;
}

/** True when `iso` is one of the currently bookable slots. */
export function pickupSlotIsAvailable(
  config: PublicTakeawayPickupConfig,
  iso: string,
  now: Date = new Date(),
): boolean {
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return false;
  const days = generatePickupDays(config, now, { includePreviousServiceDay: true });
  return days.some((day) => day.slots.some((slot) => slot.iso === target.toISOString()));
}
