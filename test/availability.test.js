const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildTimeSlots,
  findTableArrangements,
  hasCapacityConflict,
} = require("../src/availability");

test("arrival slots honor duration and service closing time", () => {
  const slots = buildTimeSlots({ dinner: { open: "19:00", close: "23:00" } }, "dinner", 30, 135);
  assert.equal(slots[0], "19:00");
  assert.equal(slots.at(-1), "20:30");
  assert.equal(slots.includes("21:00"), false);
});

test("joined seating uses only explicitly joinable tables in the same group", () => {
  const tables = [
    { id: "a1", label: "A1", capacity: 4, area: "indoor", join_group: "A", joinable: true, enabled: true },
    { id: "a2", label: "A2", capacity: 4, area: "indoor", join_group: "A", joinable: true, enabled: true },
    { id: "b1", label: "B1", capacity: 8, area: "outdoor", join_group: "B", joinable: false, enabled: true },
  ];
  const arrangements = findTableArrangements(tables, 7, new Set());
  assert.deepEqual(arrangements.map((item) => [...item.labels].sort().join("+")).sort(), ["A1+A2", "B1"]);
  assert.deepEqual(findTableArrangements(tables, 5, new Set(["b1"]), { area: "outdoor" }), []);
  assert.deepEqual(findTableArrangements(tables, 5, new Set(), { oneTable: true }).map((item) => item.labels), [["B1"]]);
});

test("overlapping active bookings cannot exceed capacity, including preparation time", () => {
  const bookings = [
    { date: "2026-12-03", time: "19:00", duration_min: 120, prep_min: 15, guests: 45, status: "CONFIRMED" },
  ];
  assert.equal(hasCapacityConflict(bookings, "2026-12-03", 19 * 60 + 90, 22 * 60, 36, 80), true);
  assert.equal(hasCapacityConflict(bookings, "2026-12-03", 19 * 60 + 135, 22 * 60, 36, 80), false);
});
