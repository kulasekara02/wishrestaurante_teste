const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const dataDirectory = path.resolve(process.env.DATA_DIRECTORY || ".data");
fs.mkdirSync(dataDirectory, { recursive: true });

const database = new DatabaseSync(path.join(dataDirectory, "wish.sqlite"));
database.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS restaurant_tables (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL UNIQUE,
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    area TEXT NOT NULL CHECK (area IN ('indoor', 'outdoor')),
    join_group TEXT,
    joinable INTEGER NOT NULL DEFAULT 0 CHECK (joinable IN (0, 1)),
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1))
  );

  CREATE TABLE IF NOT EXISTS menu_categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS menu_items (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL REFERENCES menu_categories(id),
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price_cents INTEGER CHECK (price_cents >= 0),
    ingredients TEXT NOT NULL DEFAULT '',
    allergens TEXT NOT NULL DEFAULT '',
    portion TEXT NOT NULL DEFAULT '',
    pieces INTEGER,
    photo_url TEXT NOT NULL DEFAULT '',
    available INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1))
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    reference TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT '',
    booking_date TEXT NOT NULL,
    booking_time TEXT NOT NULL,
    guests INTEGER NOT NULL CHECK (guests BETWEEN 1 AND 80),
    duration_min INTEGER NOT NULL,
    prep_min INTEGER NOT NULL,
    status TEXT NOT NULL,
    event_type TEXT NOT NULL DEFAULT '',
    group_name TEXT NOT NULL DEFAULT '',
    budget_per_person_cents INTEGER,
    seating_request TEXT NOT NULL DEFAULT '',
    seating_area TEXT NOT NULL DEFAULT 'any',
    one_table INTEGER NOT NULL DEFAULT 0,
    table_ids TEXT NOT NULL DEFAULT '[]',
    allergies TEXT NOT NULL DEFAULT '',
    dietary_requirements TEXT NOT NULL DEFAULT '',
    special_requests TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS booking_items (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    menu_item_id TEXT REFERENCES menu_items(id) ON DELETE SET NULL,
    item_name TEXT NOT NULL,
    unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100),
    instructions TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS shared_orders (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
    share_token_hash TEXT NOT NULL UNIQUE,
    owner_token_hash TEXT NOT NULL UNIQUE,
    deadline TEXT NOT NULL,
    closed_at TEXT,
    submitted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS shared_order_guests (
    id TEXT PRIMARY KEY,
    shared_order_id TEXT NOT NULL REFERENCES shared_orders(id) ON DELETE CASCADE,
    guest_name TEXT NOT NULL,
    guest_email TEXT NOT NULL,
    allergies TEXT NOT NULL DEFAULT '',
    dietary_requirements TEXT NOT NULL DEFAULT '',
    submitted_at TEXT NOT NULL,
    UNIQUE (shared_order_id, guest_email)
  );

  CREATE TABLE IF NOT EXISTS shared_order_items (
    id TEXT PRIMARY KEY,
    guest_order_id TEXT NOT NULL REFERENCES shared_order_guests(id) ON DELETE CASCADE,
    menu_item_id TEXT REFERENCES menu_items(id) ON DELETE SET NULL,
    item_name TEXT NOT NULL,
    unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100),
    instructions TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS booking_status_history (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    changed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notification_queue (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    recipient TEXT NOT NULL,
    notification_type TEXT NOT NULL,
    delivery_status TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

const defaults = {
  capacity: 80,
  durationMin: 120,
  prepMin: 15,
  preorderDeadlineHours: 2,
  openingHours: Object.fromEntries(
    ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => [
      day,
      { lunch: { open: "12:00", close: "15:30" }, dinner: { open: "19:00", close: "23:00" } },
    ]),
  ),
};

const insertSetting = database.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
for (const [key, value] of Object.entries(defaults)) {
  insertSetting.run(key, JSON.stringify(value));
}

const categories = [
  "Starters", "Soups", "Seafood and fish", "Meat", "Sushi", "Temaki", "Hossomaki",
  "Uramaki", "Gunkan", "Nigiri", "Sashimi", "Hot rolls", "Sushi sets",
  "Vegetarian dishes", "Children's menu", "Desserts", "Classic cocktails",
  "Signature cocktails", "Spritz", "Gin cocktails", "Whisky cocktails",
  "Mocktails", "Soft drinks", "Wine and other drinks",
];
const insertCategory = database.prepare(
  "INSERT OR IGNORE INTO menu_categories (id, name, sort_order) VALUES (?, ?, ?)",
);
categories.forEach((name, index) => {
  insertCategory.run(`category-${index + 1}`, name, index);
});

module.exports = { database, defaults };
