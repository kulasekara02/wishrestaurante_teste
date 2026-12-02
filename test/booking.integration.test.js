const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");

test("customer booking, admin seating, menu pricing, and capacity conflict work end-to-end", async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "wish-booking-"));
  const port = await new Promise((resolve, reject) => {
    const listener = net.createServer();
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const { port: availablePort } = listener.address();
      listener.close(() => resolve(availablePort));
    });
  });
  const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "server.js"], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(port), ADMIN_PASSWORD: "test-password", DATA_DIRECTORY: directory },
    stdio: "ignore",
  });
  context.after(() => {
    child.kill("SIGTERM");
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`${base}/api/health`);
      ready = response.ok;
      if (ready) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, "server should start");

  const login = await fetch(`${base}/api/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: "test-password" }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const adminHeaders = { "content-type": "application/json", cookie };
  const tableResponse = await fetch(`${base}/api/admin/tables`, {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ label: "A1", capacity: 8, area: "indoor", joinGroup: "A", joinable: true }),
  });
  assert.equal(tableResponse.status, 201);
  const { id: tableId } = await tableResponse.json();
  const duplicateTable = await fetch(`${base}/api/admin/tables`, {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ label: "A1", capacity: 4, area: "indoor" }),
  });
  assert.equal(duplicateTable.status, 409);
  const itemResponse = await fetch(`${base}/api/admin/items`, {
    method: "POST", headers: adminHeaders,
    body: JSON.stringify({ categoryId: "category-5", name: "Approved sushi set", priceCents: 3200 }),
  });
  assert.equal(itemResponse.status, 201);
  const { id: itemId } = await itemResponse.json();

  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const reservation = {
    customerName: "Test Guest", email: "guest@example.com", phone: "+351900000000",
    date, service: "dinner", time: "19:00", guests: 4,
    seatingArea: "indoor", tableIds: [tableId], order: [{ menuItemId: itemId, quantity: 2 }],
  };
  const created = await fetch(`${base}/api/bookings`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(reservation),
  });
  assert.equal(created.status, 201);
  const booking = await created.json();
  assert.match(booking.reference, /^WISH-\d{4}-[A-F0-9]{6}$/);
  assert.equal(booking.status, "PENDING_CONFIRMATION");
  assert.equal(booking.booking.items[0].unit_price_cents, 3200);

  const overCapacity = await fetch(`${base}/api/bookings`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...reservation, guests: 77, tableIds: undefined, order: [] }),
  });
  assert.equal(overCapacity.status, 409);

  const unavailable = await fetch(`${base}/api/availability?date=${date}&service=dinner&guests=4&area=indoor`);
  const availability = await unavailable.json();
  assert.equal(availability.slots.find((slot) => slot.time === "19:00").arrangements.length, 0);

  const confirmationWithoutTable = await fetch(`${base}/api/admin/bookings/${booking.booking.id}`, {
    method: "PATCH", headers: adminHeaders, body: JSON.stringify({ status: "CONFIRMED", tableIds: [] }),
  });
  assert.equal(confirmationWithoutTable.status, 409);

  const confirmed = await fetch(`${base}/api/admin/bookings/${booking.booking.id}`, {
    method: "PATCH", headers: adminHeaders, body: JSON.stringify({ status: "CONFIRMED", tableIds: [tableId] }),
  });
  assert.equal(confirmed.status, 200);
});
