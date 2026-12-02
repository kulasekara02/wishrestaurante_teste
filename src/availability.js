const ACTIVE_STATUSES = new Set([
  "REQUEST_RECEIVED",
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "MODIFIED",
]);

function toMinutes(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function buildTimeSlots(hours, service, intervalMinutes = 30, bookingDuration = 120) {
  const range = hours[service];
  if (!range?.open || !range?.close) return [];
  const open = toMinutes(range.open);
  const close = toMinutes(range.close);
  const lastArrival = close - bookingDuration;
  const slots = [];

  for (let time = open; time <= lastArrival; time += intervalMinutes) {
    slots.push(formatTime(time));
  }
  return slots;
}

function isOverlapping(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}

function findTableArrangements(tables, guestCount, occupiedIds, seating = {}) {
  const available = tables.filter((table) => table.enabled && !occupiedIds.has(table.id));
  const arrangements = [];

  for (const table of available) {
    if (table.capacity >= guestCount && fitsSeating([table], seating)) {
      arrangements.push({ tableIds: [table.id], labels: [table.label], capacity: table.capacity });
    }
  }

  const joinable = available.filter((table) => table.joinable && table.join_group);
  const groups = new Map();
  for (const table of joinable) {
    const list = groups.get(table.join_group) ?? [];
    list.push(table);
    groups.set(table.join_group, list);
  }

  for (const group of groups.values()) {
    const limit = Math.min(group.length, 8);
    for (let size = 2; size <= limit; size++) {
      const choose = (start, selected, capacity) => {
        if (selected.length === size) {
          if (capacity >= guestCount && fitsSeating(selected, seating)) {
            arrangements.push({
              tableIds: selected.map((table) => table.id),
              labels: selected.map((table) => table.label),
              capacity,
            });
          }
          return;
        }

        for (let index = start; index <= group.length - (size - selected.length); index++) {
          const table = group[index];
          choose(index + 1, [...selected, table], capacity + table.capacity);
        }
      };
      choose(0, [], 0);
    }
  }

  return arrangements.sort((a, b) => {
    const extraSeats = (a.capacity - guestCount) - (b.capacity - guestCount);
    return extraSeats || a.tableIds.length - b.tableIds.length;
  });
}

function fitsSeating(tables, seating) {
  if (seating.area && seating.area !== "any" && tables.some((table) => table.area !== seating.area)) {
    return false;
  }
  if (seating.oneTable && tables.length !== 1) return false;
  return true;
}

function hasCapacityConflict(bookings, date, start, end, guestCount, capacity) {
  const overlaps = bookings.filter((booking) => {
    if (booking.date !== date || !ACTIVE_STATUSES.has(booking.status)) return false;
    const bookingStart = toMinutes(booking.time);
    const bookingEnd = bookingStart + booking.duration_min + booking.prep_min;
    return isOverlapping(start, end, bookingStart, bookingEnd);
  });

  const checkpoints = new Set([start]);
  for (const booking of overlaps) {
    const bookingStart = toMinutes(booking.time);
    const bookingEnd = bookingStart + booking.duration_min + booking.prep_min;
    checkpoints.add(Math.max(start, bookingStart));
    checkpoints.add(Math.min(end, bookingEnd));
  }

  for (const point of checkpoints) {
    if (point >= end) continue;
    const seatsInUse = overlaps
      .filter((booking) => {
        const bookingStart = toMinutes(booking.time);
        return bookingStart <= point && bookingStart + booking.duration_min + booking.prep_min > point;
      })
      .reduce((total, booking) => total + booking.guests, 0);
    if (seatsInUse + guestCount > capacity) return true;
  }
  return false;
}

module.exports = {
  ACTIVE_STATUSES,
  buildTimeSlots,
  findTableArrangements,
  hasCapacityConflict,
  isOverlapping,
  toMinutes,
};
