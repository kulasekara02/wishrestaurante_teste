const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { URL } = require("node:url");
const { database: db } = require("./src/database");
const {
  ACTIVE_STATUSES,
  buildTimeSlots,
  findTableArrangements,
  hasCapacityConflict,
  toMinutes,
} = require("./src/availability");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const SECURE_COOKIES = process.env.SECURE_COOKIES === "true";
const publicDirectory = path.join(__dirname, "public");
const sessions = new Map();
const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const statuses = new Set([
  "REQUEST_RECEIVED",
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "MODIFIED",
  "CANCELLED",
  "COMPLETED",
  "NO_SHOW",
  "REJECTED",
]);

function getSetting(key) {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? JSON.parse(row.value) : null;
}

function setSetting(key, value) {
  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, JSON.stringify(value));
}

function json(response, status, value, headers = {}) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", ...headers });
  response.end(JSON.stringify(value));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        reject(Object.assign(new Error("Request body is too large"), { status: 413 }));
        request.destroy();
      }
    });
    request.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error("Request body must be valid JSON"), { status: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function getCookie(request, name) {
  const cookies = request.headers.cookie?.split(";") ?? [];
  const cookie = cookies.map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : "";
}

function isAdmin(request) {
  const token = getCookie(request, "wish_admin");
  const expiry = sessions.get(token);
  if (!expiry || expiry < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function requireAdmin(request, response) {
  if (isAdmin(request)) return true;
  json(response, 401, { error: "Please sign in to the restaurant admin panel." });
  return false;
}

function getBookings() {
  return db.prepare("SELECT * FROM bookings").all().map((booking) => ({
    ...booking,
    date: booking.booking_date,
    time: booking.booking_time,
    table_ids: JSON.parse(booking.table_ids),
  }));
}

function getTables() {
  return db.prepare("SELECT * FROM restaurant_tables ORDER BY label").all().map((table) => ({
    ...table,
    joinable: Boolean(table.joinable),
    enabled: Boolean(table.enabled),
  }));
}

function getMenu() {
  return db.prepare(`
    SELECT c.id AS category_id, c.name AS category, c.sort_order,
      i.id, i.name, i.description, i.price_cents, i.ingredients, i.allergens,
      i.portion, i.pieces, i.photo_url, i.available
    FROM menu_categories c
    LEFT JOIN menu_items i ON i.category_id = c.id
    ORDER BY c.sort_order, c.name, i.name
  `).all();
}

function validateDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value &&
    value >= new Date().toISOString().slice(0, 10);
}

function slotDetails(date, service, time, guests, seating) {
  const hours = getSetting("openingHours")[DAY_NAMES[new Date(`${date}T12:00:00`).getDay()]];
  const slots = buildTimeSlots(hours, service, 30, getSetting("durationMin"));
  if (!slots.includes(time)) return { error: "Please choose an arrival time within the selected service." };

  const capacity = getSetting("capacity");
  const durationMin = getSetting("durationMin");
  const prepMin = getSetting("prepMin");
  const start = toMinutes(time);
  const end = start + durationMin + prepMin;
  const bookings = getBookings();
  if (hasCapacityConflict(bookings, date, start, end, guests, capacity)) {
    return { error: "There is not enough capacity at that time. Please choose another arrival time." };
  }

  const overlapping = bookings.filter((booking) => {
    if (booking.booking_date !== date || !ACTIVE_STATUSES.has(booking.status)) return false;
    const bookingStart = toMinutes(booking.booking_time);
    const bookingEnd = bookingStart + booking.duration_min + booking.prep_min;
    return start < bookingEnd && bookingStart < end;
  });
  const occupiedIds = new Set(overlapping.flatMap((booking) => booking.table_ids));
  const arrangements = findTableArrangements(getTables(), guests, occupiedIds, seating);
  return {
    arrangements,
    capacity,
    durationMin,
    prepMin,
    needsManualConfirmation: arrangements.length === 0,
    remainingCapacity: Math.max(0, capacity - overlapping.reduce((sum, booking) => sum + booking.guests, 0)),
  };
}

function safeEmail(value) {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validTime(value) {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [hours, minutes] = value.split(":").map(Number);
  return hours <= 23 && minutes <= 59;
}

function isUniqueConstraint(error) {
  return error?.errcode === 2067;
}

function normalizeBooking(input) {
  const requiredStrings = ["customerName", "email", "phone", "date", "time"];
  if (requiredStrings.some((key) => typeof input[key] !== "string" || !input[key].trim())) {
    return "Please complete your name, email, phone, date and arrival time.";
  }
  if (!safeEmail(input.email.trim())) return "Please enter a valid email address.";
  if (!validateDate(input.date)) return "Please choose a valid date that is not in the past.";
  if (!Number.isInteger(input.guests) || input.guests < 1 || input.guests > 80) {
    return "Guest count must be between 1 and 80.";
  }
  if (!["lunch", "dinner"].includes(input.service)) return "Please choose lunch or dinner.";
  if (!["any", "indoor", "outdoor"].includes(input.seatingArea || "any")) {
    return "Please choose a valid seating preference.";
  }
  for (const field of ["allergies", "dietaryRequirements", "specialRequests", "seatingRequest"]) {
    if (typeof input[field] === "string" && input[field].length > 1500) {
      return "Please keep notes under 1,500 characters.";
    }
    if (typeof input.groupName === "string" && input.groupName.length > 120) return "Please keep the group name under 120 characters.";
    if (input.budgetPerPersonCents !== undefined && input.budgetPerPersonCents !== null &&
      (!Number.isInteger(input.budgetPerPersonCents) || input.budgetPerPersonCents < 0 || input.budgetPerPersonCents > 100000)) {
      return "Enter a valid budget per person.";
    }
  }
  if (input.order !== undefined && !Array.isArray(input.order)) return "Food selections are invalid.";
  if ((input.order || []).length > 50) return "Please limit the pre-order to 50 different items.";
  for (const item of input.order || []) {
    if (!item || typeof item.menuItemId !== "string" || !Number.isInteger(item.quantity) ||
      item.quantity < 1 || item.quantity > 100 ||
      (typeof item.instructions === "string" && item.instructions.length > 500)) {
      return "One of your food selections is invalid.";
    }
  }
  return null;
}

function bookingSummary(booking) {
  const items = db.prepare("SELECT item_name, unit_price_cents, quantity, instructions FROM booking_items WHERE booking_id = ?")
    .all(booking.id);
  return { ...booking, items };
}

async function notifyBooking(booking) {
  const configured = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  const recipients = [
    { email: booking.email, type: "customer_booking_request" },
    ...(process.env.RESTAURANT_NOTIFY_EMAIL
      ? [{ email: process.env.RESTAURANT_NOTIFY_EMAIL, type: "restaurant_new_booking" }]
      : []),
  ];

  for (const recipient of recipients) {
    const queueId = crypto.randomUUID();
    db.prepare(`INSERT INTO notification_queue
      (id, booking_id, recipient, notification_type, delivery_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run(queueId, booking.id, recipient.email, recipient.type, configured ? "queued" : "not_configured", new Date().toISOString());
    if (!configured) continue;

    const subject = `Wish reservation request ${booking.reference}`;
    const text = recipient.type === "customer_booking_request"
      ? `Hello ${booking.customer_name},\n\nWe have received your reservation request for ${booking.booking_date} at ${booking.booking_time} for ${booking.guests} guest(s). It is pending confirmation by the restaurant. Your reference is ${booking.reference}.\n\nWish Restaurante & Sushi`
      : `New reservation request ${booking.reference}: ${booking.customer_name}, ${booking.guests} guest(s), ${booking.booking_date} at ${booking.booking_time}. Status: pending confirmation.`;
    try {
      const result = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ from: process.env.EMAIL_FROM, to: recipient.email, subject, text }),
        signal: AbortSignal.timeout(8000),
      });
      db.prepare("UPDATE notification_queue SET delivery_status = ? WHERE id = ?")
        .run(result.ok ? "sent" : `failed_${result.status}`, queueId);
      if (!result.ok) console.error(`Email delivery failed for ${booking.reference}: HTTP ${result.status}`);
    } catch (error) {
      db.prepare("UPDATE notification_queue SET delivery_status = 'failed' WHERE id = ?").run(queueId);
      console.error(`Email delivery failed for ${booking.reference}: ${error.message}`);
    }
  }
}

async function notifyBookingStatus(bookingId, status) {
  const booking = db.prepare("SELECT reference, customer_name, email, booking_date, booking_time, guests FROM bookings WHERE id = ?")
    .get(bookingId);
  if (!booking) return;
  const recipients = [
    { email: booking.email, type: `customer_booking_${status.toLowerCase()}` },
    ...(process.env.RESTAURANT_NOTIFY_EMAIL
      ? [{ email: process.env.RESTAURANT_NOTIFY_EMAIL, type: `restaurant_booking_${status.toLowerCase()}` }]
      : []),
  ];
  const configured = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  for (const recipient of recipients) {
    const queueId = crypto.randomUUID();
    db.prepare(`INSERT INTO notification_queue
      (id, booking_id, recipient, notification_type, delivery_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run(queueId, bookingId, recipient.email, recipient.type, configured ? "queued" : "not_configured", new Date().toISOString());
    if (!configured) continue;
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: recipient.email,
          subject: `Wish reservation ${booking.reference} — ${prettyStatus(status)}`,
          text: `Hello ${booking.customer_name},\n\nYour reservation request ${booking.reference} for ${booking.guests} guest(s) on ${booking.booking_date} at ${booking.booking_time} is now ${prettyStatus(status).toLowerCase()}.\n\nWish Restaurante & Sushi`,
        }),
        signal: AbortSignal.timeout(8000),
      });
      db.prepare("UPDATE notification_queue SET delivery_status = ? WHERE id = ?")
        .run(response.ok ? "sent" : `failed_${response.status}`, queueId);
      if (!response.ok) console.error(`Status email failed for ${booking.reference}: HTTP ${response.status}`);
    } catch (error) {
      db.prepare("UPDATE notification_queue SET delivery_status = 'failed' WHERE id = ?").run(queueId);
      console.error(`Status email failed for ${booking.reference}: ${error.message}`);
    }
  }
}

function prettyStatus(status) {
  return status.replaceAll("_", " ").toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase());
}

async function handleApi(request, response, url) {
  const pathname = url.pathname;
  const method = request.method;

  if (pathname === "/api/health" && method === "GET") {
    return json(response, 200, { ok: true });
  }
  if (pathname === "/api/config" && method === "GET") {
    return json(response, 200, {
      name: "Wish Restaurante & Sushi",
      address: "Largo da Igreja da Foz, 105–107, Porto, Portugal",
      phone: "+351 912 375 313",
      email: "geral@wishrestaurante.com",
      website: "https://wishrestaurante.com/",
      capacity: getSetting("capacity"),
      openingHours: getSetting("openingHours"),
    });
  }
  if (pathname === "/api/menu" && method === "GET") {
    return json(response, 200, { menu: getMenu().filter((item) => item.id && item.available) });
  }
  if (pathname === "/api/availability" && method === "GET") {
    const date = url.searchParams.get("date");
    const service = url.searchParams.get("service");
    const guests = Number(url.searchParams.get("guests"));
    if (!validateDate(date) || !["lunch", "dinner"].includes(service) ||
      !Number.isInteger(guests) || guests < 1 || guests > 80) {
      return json(response, 400, { error: "Choose a valid date, service and guest count." });
    }
    const day = DAY_NAMES[new Date(`${date}T12:00:00`).getDay()];
    const hours = getSetting("openingHours")[day];
    const seating = {
      area: url.searchParams.get("area") || "any",
      oneTable: url.searchParams.get("oneTable") === "true",
    };
    const slots = buildTimeSlots(hours, service, 30, getSetting("durationMin")).map((time) => {
      const availability = slotDetails(date, service, time, guests, seating);
      return {
        time,
        available: !availability.error,
        arrangements: availability.arrangements || [],
        needsManualConfirmation: availability.needsManualConfirmation,
        remainingCapacity: availability.remainingCapacity,
      };
    }).filter((slot) => slot.available);
    return json(response, 200, { slots });
  }
  if (pathname === "/api/bookings" && method === "POST") {
    const input = await readBody(request);
    const error = normalizeBooking(input);
    if (error) return json(response, 400, { error });

    const seating = { area: input.seatingArea || "any", oneTable: input.oneTable === true };
    const availability = slotDetails(input.date, input.service, input.time, input.guests, seating);
    if (availability.error) return json(response, 409, { error: availability.error });

    let arrangement;
    if (input.tableIds !== undefined) {
      if (!Array.isArray(input.tableIds) || !input.tableIds.every((id) => typeof id === "string")) {
        return json(response, 400, { error: "The selected table arrangement is invalid." });
      }
      arrangement = availability.arrangements.find((option) =>
        option.tableIds.length === input.tableIds.length && option.tableIds.every((id) => input.tableIds.includes(id)));
      if (!arrangement) return json(response, 409, { error: "That table arrangement is no longer available." });
    }

    const order = [];
    for (const selection of input.order || []) {
      const item = db.prepare("SELECT id, name, price_cents FROM menu_items WHERE id = ? AND available = 1")
        .get(selection.menuItemId);
      if (!item || item.price_cents === null) {
        return json(response, 409, { error: "A selected menu item is unavailable for pre-order right now." });
      }
      order.push({
        ...selection,
        name: item.name,
        price: item.price_cents,
      });
    }

    const id = crypto.randomUUID();
    const reference = `WISH-${new Date().getFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const now = new Date().toISOString();
    const booking = {
      id,
      reference,
      customer_name: input.customerName.trim().slice(0, 150),
      email: input.email.trim().toLowerCase(),
      phone: input.phone.trim().slice(0, 40),
      country: String(input.country || "").trim().slice(0, 80),
      booking_date: input.date,
      booking_time: input.time,
      guests: input.guests,
      duration_min: availability.durationMin,
      prep_min: availability.prepMin,
      status: "PENDING_CONFIRMATION",
      event_type: String(input.eventType || "").slice(0, 80),
      group_name: String(input.groupName || "").trim().slice(0, 120),
      budget_per_person_cents: input.budgetPerPersonCents ?? null,
      seating_request: String(input.seatingRequest || "").slice(0, 1500),
      seating_area: seating.area,
      one_table: seating.oneTable ? 1 : 0,
      table_ids: JSON.stringify(arrangement?.tableIds || []),
      allergies: String(input.allergies || "").slice(0, 1500),
      dietary_requirements: String(input.dietaryRequirements || "").slice(0, 1500),
      special_requests: String(input.specialRequests || "").slice(0, 1500),
      created_at: now,
    };

    db.exec("BEGIN IMMEDIATE");
    try {
      const freshAvailability = slotDetails(input.date, input.service, input.time, input.guests, seating);
      if (freshAvailability.error) throw Object.assign(new Error(freshAvailability.error), { conflict: true });
      if (arrangement && !freshAvailability.arrangements.some((option) =>
        option.tableIds.length === arrangement.tableIds.length &&
        option.tableIds.every((tableId) => arrangement.tableIds.includes(tableId)))) {
        throw Object.assign(new Error("That table arrangement has just become unavailable."), { conflict: true });
      }
      db.prepare(`INSERT INTO bookings (
        id, reference, customer_name, email, phone, country, booking_date, booking_time,
        guests, duration_min, prep_min, status, event_type, group_name, budget_per_person_cents, seating_request, seating_area,
        one_table, table_ids, allergies, dietary_requirements, special_requests, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(
          booking.id, booking.reference, booking.customer_name, booking.email, booking.phone, booking.country,
          booking.booking_date, booking.booking_time, booking.guests, booking.duration_min, booking.prep_min,
          booking.status, booking.event_type, booking.group_name, booking.budget_per_person_cents, booking.seating_request, booking.seating_area, booking.one_table,
          booking.table_ids, booking.allergies, booking.dietary_requirements, booking.special_requests, booking.created_at,
        );
      db.prepare(`INSERT INTO booking_status_history (id, booking_id, status, note, changed_at)
        VALUES (?, ?, ?, ?, ?)`)
        .run(crypto.randomUUID(), booking.id, booking.status, "Reservation request received", now);
      for (const selection of order) {
        db.prepare(`INSERT INTO booking_items (id, booking_id, menu_item_id, item_name, unit_price_cents, quantity, instructions)
          VALUES (?, ?, ?, ?, ?, ?, ?)`)
          .run(
            crypto.randomUUID(), booking.id, selection.menuItemId, selection.name, selection.price,
            selection.quantity, String(selection.instructions || "").slice(0, 500),
          );
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      if (error.conflict) return json(response, 409, { error: error.message });
      throw error;
    }
    await notifyBooking(booking);
    return json(response, 201, {
      reference,
      status: booking.status,
      message: "Your request is received and is pending confirmation from the restaurant.",
      booking: bookingSummary(booking),
    });
  }

  if (pathname === "/api/admin/login" && method === "POST") {
    if (!ADMIN_PASSWORD) return json(response, 503, { error: "Admin access is not configured. Set ADMIN_PASSWORD on the server." });
    const input = await readBody(request);
    const candidate = Buffer.from(String(input.password || ""));
    const expected = Buffer.from(ADMIN_PASSWORD);
    if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
      return json(response, 401, { error: "The password is incorrect." });
    }
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, Date.now() + 8 * 60 * 60 * 1000);
    return json(response, 200, { ok: true }, {
      "set-cookie": `wish_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${SECURE_COOKIES || request.socket.encrypted ? "; Secure" : ""}`,
    });
  }
  if (pathname === "/api/admin/logout" && method === "POST") {
    sessions.delete(getCookie(request, "wish_admin"));
    return json(response, 200, { ok: true }, {
      "set-cookie": "wish_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
    });
  }
  if (!pathname.startsWith("/api/admin/")) {
    return json(response, 404, { error: "Not found." });
  }
  if (!requireAdmin(request, response)) return;

  if (pathname === "/api/admin/data" && method === "GET") {
    return json(response, 200, {
      bookings: getBookings().map(bookingSummary).sort((a, b) =>
        `${a.booking_date}T${a.booking_time}`.localeCompare(`${b.booking_date}T${b.booking_time}`)),
      tables: getTables(),
      menu: getMenu(),
      settings: {
        capacity: getSetting("capacity"),
        durationMin: getSetting("durationMin"),
        prepMin: getSetting("prepMin"),
        openingHours: getSetting("openingHours"),
      },
      notifications: db.prepare("SELECT * FROM notification_queue ORDER BY created_at DESC LIMIT 50").all(),
    });
  }
  if (pathname === "/api/admin/settings" && method === "PUT") {
    const input = await readBody(request);
    if (input.capacity !== undefined && (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 80)) {
      return json(response, 400, { error: "Capacity must be between 1 and 80." });
    }
    if (input.durationMin !== undefined && (!Number.isInteger(input.durationMin) || input.durationMin < 30 || input.durationMin > 360)) {
      return json(response, 400, { error: "Booking duration must be from 30 to 360 minutes." });
    }
    if (input.prepMin !== undefined && (!Number.isInteger(input.prepMin) || input.prepMin < 0 || input.prepMin > 120)) {
      return json(response, 400, { error: "Preparation time must be from 0 to 120 minutes." });
    }
    if (input.openingHours !== undefined) {
      const days = Object.keys(getSetting("openingHours"));
      if (!input.openingHours || days.some((day) => {
        const services = input.openingHours[day];
        if (!services) return true;
        return ["lunch", "dinner"].some((service) => {
          const range = services[service];
          return !range || !validTime(range.open) || !validTime(range.close) ||
            toMinutes(range.open) >= toMinutes(range.close);
        });
      })) return json(response, 400, { error: "Opening hours must include valid lunch and dinner ranges for all days." });
    }
    for (const key of ["capacity", "durationMin", "prepMin", "openingHours"]) {
      if (input[key] !== undefined) setSetting(key, input[key]);
    }
    return json(response, 200, { ok: true });
  }
  if (pathname === "/api/admin/tables" && method === "POST") {
    const input = await readBody(request);
    if (typeof input.label !== "string" || !input.label.trim() ||
      !Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 80 ||
      !["indoor", "outdoor"].includes(input.area) ||
      (input.joinGroup && typeof input.joinGroup !== "string")) {
      return json(response, 400, { error: "Enter a table name, a capacity from 1 to 80, and an indoor/outdoor location." });
    }
    const id = crypto.randomUUID();
    try {
      db.prepare(`INSERT INTO restaurant_tables (id, label, capacity, area, join_group, joinable, enabled)
        VALUES (?, ?, ?, ?, ?, ?, 1)`)
        .run(id, input.label.trim().slice(0, 30), input.capacity, input.area,
          input.joinGroup?.trim().slice(0, 30) || null, input.joinable ? 1 : 0);
    } catch (error) {
      if (isUniqueConstraint(error)) return json(response, 409, { error: "A table with that name already exists." });
      throw error;
    }
    return json(response, 201, { id });
  }
  const tableMatch = pathname.match(/^\/api\/admin\/tables\/([0-9a-f-]+)$/i);
  if (tableMatch && method === "DELETE") {
    const used = db.prepare("SELECT COUNT(*) AS count FROM bookings WHERE status != 'CANCELLED' AND table_ids LIKE ?")
      .get(`%${tableMatch[1]}%`).count;
    if (used) return json(response, 409, { error: "This table is assigned to a booking. Disable it instead." });
    db.prepare("DELETE FROM restaurant_tables WHERE id = ?").run(tableMatch[1]);
    return json(response, 200, { ok: true });
  }
  if (tableMatch && method === "PUT") {
    const input = await readBody(request);
    if (typeof input.label !== "string" || !input.label.trim() ||
      !Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 80 ||
      !["indoor", "outdoor"].includes(input.area)) {
      return json(response, 400, { error: "Enter a table name, a capacity from 1 to 80, and an indoor/outdoor location." });
    }
    try {
      db.prepare(`UPDATE restaurant_tables SET label = ?, capacity = ?, area = ?, join_group = ?,
        joinable = ?, enabled = ? WHERE id = ?`)
        .run(input.label.trim().slice(0, 30), input.capacity, input.area, input.joinGroup?.trim().slice(0, 30) || null,
          input.joinable ? 1 : 0, input.enabled === false ? 0 : 1, tableMatch[1]);
    } catch (error) {
      if (isUniqueConstraint(error)) return json(response, 409, { error: "A table with that name already exists." });
      throw error;
    }
    return json(response, 200, { ok: true });
  }
  if (pathname === "/api/admin/categories" && method === "POST") {
    const input = await readBody(request);
    if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 80) {
      return json(response, 400, { error: "Enter a category name up to 80 characters." });
    }
    const id = crypto.randomUUID();
    try {
      db.prepare("INSERT INTO menu_categories (id, name, sort_order) VALUES (?, ?, ?)")
        .run(id, input.name.trim(), db.prepare("SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM menu_categories").get().next);
    } catch (error) {
      if (isUniqueConstraint(error)) return json(response, 409, { error: "That menu category already exists." });
      throw error;
    }
    return json(response, 201, { id });
  }
  if (pathname === "/api/admin/items" && method === "POST") {
    const input = await readBody(request);
    const error = validateMenuItem(input);
    if (error) return json(response, 400, { error });
    const id = crypto.randomUUID();
    saveMenuItem(id, input);
    return json(response, 201, { id });
  }
  const itemMatch = pathname.match(/^\/api\/admin\/items\/([0-9a-f-]+)$/i);
  if (itemMatch && method === "PUT") {
    const input = await readBody(request);
    const error = validateMenuItem(input);
    if (error) return json(response, 400, { error });
    saveMenuItem(itemMatch[1], input);
    return json(response, 200, { ok: true });
  }
  if (itemMatch && method === "DELETE") {
    db.prepare("UPDATE menu_items SET available = 0 WHERE id = ?").run(itemMatch[1]);
    return json(response, 200, { ok: true });
  }
  const bookingMatch = pathname.match(/^\/api\/admin\/bookings\/([0-9a-f-]+)$/i);
  if (bookingMatch && method === "PATCH") {
    const input = await readBody(request);
    const booking = getBookings().find((item) => item.id === bookingMatch[1]);
    if (!booking) return json(response, 404, { error: "Booking not found." });
    if (!statuses.has(input.status)) return json(response, 400, { error: "Choose a valid booking status." });
    let tableIds = input.tableIds === undefined ? booking.table_ids : input.tableIds;
    if (!Array.isArray(tableIds) || !tableIds.every((id) => typeof id === "string")) {
      return json(response, 400, { error: "Table assignment is invalid." });
    }
    if (input.status === "CONFIRMED") {
      if (!tableIds.length) return json(response, 409, { error: "Assign a real table or table combination before confirming." });
      const conflicts = getBookings().filter((item) => item.id !== booking.id &&
        ACTIVE_STATUSES.has(item.status) && item.booking_date === booking.booking_date);
      const start = toMinutes(booking.booking_time);
      const end = start + booking.duration_min + booking.prep_min;
      if (hasCapacityConflict(conflicts, booking.booking_date, start, end, booking.guests, getSetting("capacity"))) {
        return json(response, 409, { error: "Confirming this reservation would exceed the restaurant's configured capacity." });
      }
      const overlapping = conflicts.filter((item) => {
        const otherStart = toMinutes(item.booking_time);
        const otherEnd = otherStart + item.duration_min + item.prep_min;
        return start < otherEnd && otherStart < end;
      });
      const occupiedIds = new Set(overlapping.flatMap((item) => item.table_ids));
      const validArrangements = findTableArrangements(getTables(), booking.guests, occupiedIds, {
        area: booking.seating_area,
        oneTable: Boolean(booking.one_table),
      });
      const assignmentIsValid = validArrangements.some((arrangement) =>
        arrangement.tableIds.length === tableIds.length && arrangement.tableIds.every((id) => tableIds.includes(id)));
      if (!assignmentIsValid) return json(response, 409, { error: "The selected tables cannot seat this group in the requested arrangement." });
      if (conflicts.some((item) => {
        const otherStart = toMinutes(item.booking_time);
        const otherEnd = otherStart + item.duration_min + item.prep_min;
        return start < otherEnd && otherStart < end && item.table_ids.some((id) => tableIds.includes(id));
      })) return json(response, 409, { error: "One or more selected tables are already assigned at that time." });
    }
    db.prepare("UPDATE bookings SET status = ?, table_ids = ? WHERE id = ?")
      .run(input.status, JSON.stringify(tableIds), booking.id);
    db.prepare(`INSERT INTO booking_status_history (id, booking_id, status, note, changed_at)
      VALUES (?, ?, ?, ?, ?)`)
      .run(crypto.randomUUID(), booking.id, input.status, String(input.note || "").slice(0, 500), new Date().toISOString());
    if (booking.status !== input.status) await notifyBookingStatus(booking.id, input.status);
    return json(response, 200, { ok: true });
  }
  return json(response, 404, { error: "Not found." });
}

function validateMenuItem(input) {
  if (typeof input.categoryId !== "string" ||
    !db.prepare("SELECT id FROM menu_categories WHERE id = ?").get(input.categoryId)) return "Choose an existing menu category.";
  if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 120) return "Enter an item name up to 120 characters.";
  if (input.priceCents !== null && input.priceCents !== undefined &&
    (!Number.isInteger(input.priceCents) || input.priceCents < 0 || input.priceCents > 1000000)) {
    return "Enter a valid price in cents, or leave it empty.";
  }
  if (input.photoUrl && !/^https:\/\//i.test(input.photoUrl)) return "Photo links must use HTTPS.";
  if (input.photoUrl && input.photoUrl.length > 2048) return "Photo links must be 2,048 characters or fewer.";
  if (input.pieces !== undefined && input.pieces !== null &&
    (!Number.isInteger(input.pieces) || input.pieces < 1 || input.pieces > 100)) return "Pieces must be between 1 and 100.";
  for (const key of ["description", "ingredients", "allergens", "portion", "photoUrl"]) {
    if (input[key] !== undefined && typeof input[key] !== "string") return "Menu details must be text.";
  }
  return null;
}

function saveMenuItem(id, input) {
  db.prepare(`INSERT INTO menu_items
    (id, category_id, name, description, price_cents, ingredients, allergens, portion, pieces, photo_url, available)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET category_id=excluded.category_id, name=excluded.name,
      description=excluded.description, price_cents=excluded.price_cents,
      ingredients=excluded.ingredients, allergens=excluded.allergens, portion=excluded.portion,
      pieces=excluded.pieces, photo_url=excluded.photo_url, available=excluded.available`)
    .run(
      id, input.categoryId, input.name.trim(), input.description || "", input.priceCents ?? null,
      input.ingredients || "", input.allergens || "", input.portion || "", input.pieces || null,
      input.photoUrl || "", input.available === false ? 0 : 1,
    );
}

function serveStatic(request, response, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  if (pathname === "/admin" || pathname === "/admin/") pathname = "/admin.html";
  const resolved = path.resolve(publicDirectory, `.${pathname}`);
  if (!resolved.startsWith(`${publicDirectory}${path.sep}`)) {
    response.writeHead(403);
    return response.end("Forbidden");
  }
  fs.readFile(resolved, (error, content) => {
    if (error) {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      return response.end("Not found");
    }
    const types = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".svg": "image/svg+xml",
    };
    response.writeHead(200, {
      "content-type": types[path.extname(resolved)] || "application/octet-stream",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "content-security-policy": "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-src https://www.google.com",
    });
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
    } else if (request.method === "GET") {
      serveStatic(request, response, url);
    } else {
      json(response, 405, { error: "Method not allowed." });
    }
  } catch (error) {
    console.error(error);
    if (!response.headersSent) json(response, error.status || 500, { error: error.status ? error.message : "The request could not be completed." });
    else response.destroy();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Wish booking website listening on http://${HOST}:${PORT}`);
  if (!ADMIN_PASSWORD) console.warn("Admin panel is disabled until ADMIN_PASSWORD is configured.");
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
