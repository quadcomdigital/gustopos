import test from "node:test";
import assert from "node:assert/strict";
import { normalizePublicTakeawayConfig } from "@gustopos/shared";
import { generatePickupDays, pickupSlotIsAvailable } from "./utils/pickup-slots";

const config = normalizePublicTakeawayConfig({
  pickup: {
    enabled: true,
    timezone: "Europe/Rome",
    leadMinutes: 30,
    slotMinutes: 15,
    maxDaysAhead: 3,
    lastSlotBeforeCloseMinutes: 30,
    weekly: [
      { weekday: 0, closed: false, open: "18:00", close: "01:00" },
      { weekday: 1, closed: false, open: "18:00", close: "01:00" },
      { weekday: 2, closed: false, open: "18:00", close: "01:00" },
      { weekday: 3, closed: false, open: "18:00", close: "01:00" },
      { weekday: 4, closed: true, open: "18:00", close: "01:00" },
      { weekday: 5, closed: false, open: "18:00", close: "01:00" },
      { weekday: 6, closed: false, open: "18:00", close: "01:00" },
    ],
    closedDates: [],
  },
}).pickup;

// Wednesday 2 December 2026, 17:00 in Rome (CET).
const now = new Date("2026-12-02T16:00:00.000Z");

test("generates 18:00 → 00:30 slots and marks after-midnight slots", () => {
  const days = generatePickupDays(config, now);
  const wednesday = days.find((day) => day.date === "2026-12-02");
  assert.ok(wednesday);
  assert.equal(wednesday.slots[0]?.time, "18:00");
  assert.equal(wednesday.slots[0]?.nextDay, false);
  const last = wednesday.slots.at(-1);
  assert.equal(last?.time, "00:30");
  assert.equal(last?.nextDay, true);
  assert.equal(wednesday.slots.some((slot) => slot.time === "00:45"), false);
});

test("Thursday is closed but Friday is bookable", () => {
  const days = generatePickupDays(config, now);
  const thursday = days.find((day) => day.date === "2026-12-03");
  const friday = days.find((day) => day.date === "2026-12-04");
  assert.equal(thursday?.closed, true);
  assert.equal(thursday?.slots.length, 0);
  assert.equal(friday?.closed, false);
  assert.equal(friday?.slots[0]?.time, "18:00");
});

test("lead time removes slots too close to now", () => {
  const late = new Date("2026-12-02T17:50:00.000Z"); // 18:50 Rome
  const days = generatePickupDays(config, late);
  const wednesday = days.find((day) => day.date === "2026-12-02");
  assert.equal(wednesday?.slots.some((slot) => slot.time === "18:00"), false);
  assert.equal(wednesday?.slots.some((slot) => slot.time === "19:30"), true);
});

test("pickupSlotIsAvailable rejects an off-grid instant", () => {
  const days = generatePickupDays(config, now);
  const first = days.find((day) => day.date === "2026-12-02")?.slots[0];
  assert.ok(first);
  assert.equal(pickupSlotIsAvailable(config, first.iso, now), true);
  assert.equal(pickupSlotIsAvailable(config, "2026-12-02T19:37:00.000Z", now), false);
  assert.equal(pickupSlotIsAvailable(config, "2026-12-03T19:00:00.000Z", now), false); // Thursday
});
