const loginPanel = document.querySelector("#login-panel");
const dashboard = document.querySelector("#dashboard");
const loginMessage = document.querySelector("#login-message");
const adminMessage = document.querySelector("#admin-message");
let data;
let editingItemId = null;
const isGitHubPages = location.hostname.endsWith(".github.io");
const appBasePath = isGitHubPages ? `/${location.pathname.split("/").filter(Boolean)[0] || ""}` : "";
const apiUrl = (path) => `${appBasePath}${path}`;

const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);
const price = (cents) => (cents == null ? "" : (cents / 100).toFixed(2));
const prettyStatus = (status) => status.replaceAll("_", " ").toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase());

async function api(url, options = {}) {
  const response = await fetch(apiUrl(url), {
    ...options,
    headers: { ...(options.body ? { "content-type": "application/json" } : {}), ...options.headers },
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "The request could not be completed.");
  return result;
}

function message(text, isError = false) {
  adminMessage.textContent = text;
  adminMessage.className = isError ? "admin-error" : "admin-success";
}

function renderReservations() {
  const rows = [...data.bookings].sort((a, b) =>
    `${a.booking_date}T${a.booking_time}`.localeCompare(`${b.booking_date}T${b.booking_time}`));
  const calendarDate = document.querySelector("#calendar-date");
  if (!calendarDate.value) calendarDate.value = new Date().toISOString().slice(0, 10);
  const dateBookings = rows.filter((booking) => booking.booking_date === calendarDate.value);
  document.querySelector("#calendar-view").innerHTML = dateBookings.length
    ? `<div class="calendar-list">${dateBookings.map((booking) => `<div><strong>${escapeHTML(booking.booking_time)}</strong> · ${escapeHTML(booking.guests)} guests · ${escapeHTML(booking.customer_name)} · ${escapeHTML(prettyStatus(booking.status))}</div>`).join("")}</div>`
    : '<p class="muted">No bookings for this date.</p>';
  const active = new Set(["REQUEST_RECEIVED", "PENDING_CONFIRMATION", "CONFIRMED", "MODIFIED"]);
  const slotTotals = new Map();
  for (const booking of rows.filter((item) => active.has(item.status))) {
    const key = `${booking.booking_date} ${booking.booking_time}`;
    slotTotals.set(key, (slotTotals.get(key) || 0) + booking.guests);
  }
  const totalsMarkup = slotTotals.size
    ? `<p class="slot-totals"><strong>Guests by arrival time:</strong> ${[...slotTotals].map(([slot, count]) => `${escapeHTML(slot)} — ${escapeHTML(count)}`).join(" · ")}</p>`
    : "";
  if (!rows.length) {
    document.querySelector("#reservations").innerHTML = '<p class="muted">No reservation requests have been received yet.</p>';
    return;
  }
  document.querySelector("#reservations").innerHTML = `${totalsMarkup}<table class="admin-table"><thead><tr>
    <th>Date / time</th><th>Guests</th><th>Customer & requests</th><th>Pre-order</th><th>Seating</th><th>Status</th><th>Update</th>
    </tr></thead><tbody>${rows.map((booking) => {
    const assigned = booking.table_ids || [];
    const order = booking.items.map((item) => `${item.quantity} × ${escapeHTML(item.item_name)} (€${price(item.unit_price_cents)})${item.instructions ? ` — ${escapeHTML(item.instructions)}` : ""}`).join("<br>");
    const sharedOrder = booking.shared_order;
    return `<tr>
      <td>${escapeHTML(booking.booking_date)}<br>${escapeHTML(booking.booking_time)}<br><small>${escapeHTML(booking.reference)}</small></td>
      <td>${escapeHTML(booking.guests)}</td>
      <td>${escapeHTML(booking.customer_name)}<br><a href="mailto:${escapeHTML(booking.email)}">${escapeHTML(booking.email)}</a><br>${escapeHTML(booking.phone)}
        ${booking.event_type ? `<br><b>${escapeHTML(booking.event_type)}</b>` : ""}
        ${booking.group_name ? `<br><strong>Group:</strong> ${escapeHTML(booking.group_name)}` : ""}
        ${booking.budget_per_person_cents != null ? `<br><strong>Budget:</strong> €${escapeHTML(price(booking.budget_per_person_cents))} / person` : ""}
        ${booking.allergies ? `<br><strong>Allergies:</strong> ${escapeHTML(booking.allergies)}` : ""}
        ${booking.dietary_requirements ? `<br><strong>Dietary:</strong> ${escapeHTML(booking.dietary_requirements)}` : ""}
        ${booking.seating_request ? `<br><strong>Seating:</strong> ${escapeHTML(booking.seating_request)}` : ""}
        ${booking.special_requests ? `<br><strong>Notes:</strong> ${escapeHTML(booking.special_requests)}` : ""}
      </td><td>${order || "—"}${sharedOrder ? `<br><strong>Shared food order:</strong> ${sharedOrder.guests.length} / ${sharedOrder.guestsExpected} guests · ${sharedOrder.submitted ? "Submitted" : sharedOrder.closed ? "Closed" : "Open"}<br>Total ${`€${price(sharedOrder.totalCents)}`}<br>${sharedOrder.guests.map((guest) => `${escapeHTML(guest.name)}${guest.allergies ? ` · Allergies: ${escapeHTML(guest.allergies)}` : ""}${guest.dietaryRequirements ? ` · Dietary: ${escapeHTML(guest.dietaryRequirements)}` : ""}`).join("<br>")}<br>${sharedOrder.items.map((item) => `${escapeHTML(item.quantity)} × ${escapeHTML(item.item_name)} (${escapeHTML(item.guest_name)})`).join("<br>")}
        ${!sharedOrder.submitted ? `<br><button class="admin-action" data-submit-shared="${escapeHTML(booking.id)}">Close & submit food order</button>` : ""}` : ""}</td>
      <td><select multiple data-tables="${escapeHTML(booking.id)}" aria-label="Table assignment for ${escapeHTML(booking.reference)}" size="3">
        ${data.tables.filter((table) => table.enabled).map((table) => `<option value="${escapeHTML(table.id)}" ${assigned.includes(table.id) ? "selected" : ""}>${escapeHTML(table.label)} · ${escapeHTML(table.capacity)} seats</option>`).join("")}
      </select><br><small>Hold Ctrl/Cmd to select multiple tables.</small></td>
      <td><span class="status-pill">${escapeHTML(prettyStatus(booking.status))}</span></td>
      <td><select data-status="${escapeHTML(booking.id)}">
        ${["REQUEST_RECEIVED", "PENDING_CONFIRMATION", "CONFIRMED", "MODIFIED", "CANCELLED", "COMPLETED", "NO_SHOW", "REJECTED"].map((status) =>
        `<option value="${status}" ${booking.status === status ? "selected" : ""}>${escapeHTML(prettyStatus(status))}</option>`).join("")}
      </select><button class="admin-action" data-save-booking="${escapeHTML(booking.id)}">Save</button></td>
    </tr>`;
  }).join("")}</tbody></table>`;
}

function renderTables() {
  if (!data.tables.length) {
    document.querySelector("#tables").innerHTML = '<p class="muted">No restaurant tables configured. Add the real table layout above before confirming reservations.</p>';
    return;
  }
  document.querySelector("#tables").innerHTML = `<div class="table-layout-grid">${data.tables.map((table) =>
    `<div class="table-layout-card ${table.enabled ? "" : "is-disabled"}"><strong>${escapeHTML(table.label)}</strong><span>${escapeHTML(table.capacity)} seats · ${escapeHTML(table.area)}</span><small>${table.joinable && table.join_group ? `Joins ${escapeHTML(table.join_group)}` : "Standalone"}</small></div>`).join("")}</div>
    <table class="admin-table"><thead><tr><th>Table</th><th>Capacity</th><th>Area</th><th>Join group</th><th>Joinable</th><th>Enabled</th><th>Save</th></tr></thead><tbody>
    ${data.tables.map((table) => `<tr>
      <td><input data-table-label="${escapeHTML(table.id)}" value="${escapeHTML(table.label)}" maxlength="30" aria-label="Table name"></td>
      <td><input data-table-capacity="${escapeHTML(table.id)}" type="number" min="1" max="80" value="${escapeHTML(table.capacity)}" aria-label="Table capacity"></td>
      <td><select data-table-area="${escapeHTML(table.id)}"><option value="indoor" ${table.area === "indoor" ? "selected" : ""}>Indoor</option><option value="outdoor" ${table.area === "outdoor" ? "selected" : ""}>Outdoor</option></select></td>
      <td><input data-table-group="${escapeHTML(table.id)}" value="${escapeHTML(table.join_group || "")}" maxlength="30" aria-label="Join group"></td>
      <td><input data-table-joinable="${escapeHTML(table.id)}" type="checkbox" ${table.joinable ? "checked" : ""} aria-label="Can join"></td>
      <td><input data-table-enabled="${escapeHTML(table.id)}" type="checkbox" ${table.enabled ? "checked" : ""} aria-label="Enabled"></td>
      <td><button class="admin-action" data-save-table="${escapeHTML(table.id)}">Save</button><button class="admin-action" data-delete-table="${escapeHTML(table.id)}">Remove</button></td>
    </tr>`).join("")}
  </tbody></table>`;
}

function renderSettings() {
  const form = document.querySelector("#settings-form");
  form.elements.capacity.value = data.settings.capacity;
  form.elements.durationMin.value = data.settings.durationMin;
  form.elements.prepMin.value = data.settings.prepMin;
  form.elements.preorderDeadlineHours.value = data.settings.preorderDeadlineHours;
  const dayLabels = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  document.querySelector("#hours-editor").innerHTML = `<h3>Arrival windows by day</h3><div class="hours-grid">${dayLabels.map((day) => `
    <div class="hours-day"><strong>${day}</strong><label>Lunch opens<input name="${day}-lunch-open" type="time" value="${escapeHTML(data.settings.openingHours[day].lunch.open)}"></label><label>Lunch closes<input name="${day}-lunch-close" type="time" value="${escapeHTML(data.settings.openingHours[day].lunch.close)}"></label><label>Dinner opens<input name="${day}-dinner-open" type="time" value="${escapeHTML(data.settings.openingHours[day].dinner.open)}"></label><label>Dinner closes<input name="${day}-dinner-close" type="time" value="${escapeHTML(data.settings.openingHours[day].dinner.close)}"></label></div>`).join("")}</div>`;
}

function renderMenu() {
  const categories = [...new Map(data.menu.map((item) => [item.category_id, item])).values()];
  const categorySelect = document.querySelector("#menu-form [name=categoryId]");
  categorySelect.innerHTML = categories.map((item) => `<option value="${escapeHTML(item.category_id)}">${escapeHTML(item.category)}</option>`).join("");
  const items = data.menu.filter((item) => item.id);
  document.querySelector("#menu-items").innerHTML = items.length
    ? `<table class="admin-table"><thead><tr><th>Category</th><th>Name</th><th>Price</th><th>Availability</th><th>Action</th></tr></thead><tbody>${items.map((item) =>
      `<tr><td>${escapeHTML(item.category)}</td><td>${escapeHTML(item.name)}</td><td>${item.price_cents == null ? "—" : `€${price(item.price_cents)}`}</td><td>${item.available ? "Published" : "Hidden"}</td><td><button class="admin-action" data-edit-item="${escapeHTML(item.id)}">Edit</button>${item.available ? `<button class="admin-action" data-hide-item="${escapeHTML(item.id)}">Hide</button>` : ""}</td></tr>`).join("")}</tbody></table>`
    : '<p class="muted">No dishes or drinks added yet. Enter only approved menu details.</p>';
}

function renderNotifications() {
  const notifications = data.notifications;
  document.querySelector("#notifications").innerHTML = notifications.length
    ? `<table class="admin-table"><thead><tr><th>Created</th><th>Type</th><th>Recipient</th><th>Delivery</th></tr></thead><tbody>${notifications.map((item) =>
      `<tr><td>${escapeHTML(item.created_at)}</td><td>${escapeHTML(item.notification_type)}</td><td>${escapeHTML(item.recipient)}</td><td>${escapeHTML(item.delivery_status)}</td></tr>`).join("")}</tbody></table>`
    : '<p class="muted">No booking notifications yet.</p>';
}

async function loadDashboard() {
  data = await api("/api/admin/data");
  loginPanel.hidden = true;
  dashboard.hidden = false;
  renderReservations();
  renderTables();
  renderSettings();
  renderMenu();
  renderNotifications();
}

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.className = "";
  loginMessage.textContent = "";
  try {
    const password = new FormData(event.currentTarget).get("password");
    await api("/api/admin/login", { method: "POST", body: JSON.stringify({ password }) });
    await loadDashboard();
  } catch (error) {
    loginMessage.className = "admin-error";
    loginMessage.textContent = error.message;
  }
});

if (isGitHubPages) {
  const loginForm = document.querySelector("#login-form");
  loginForm.querySelectorAll("input, button").forEach((control) => { control.disabled = true; });
  document.querySelector("#login-message").textContent =
    "The admin panel is only available on the live Node.js booking server; GitHub Pages is a static preview.";
}

document.querySelector("#logout").addEventListener("click", async () => {
  await api("/api/admin/logout", { method: "POST" });
  dashboard.hidden = true;
  loginPanel.hidden = false;
  document.querySelector("#login-form").reset();
});
document.querySelector("#calendar-date").addEventListener("change", renderReservations);

document.querySelector("#table-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  try {
    await api("/api/admin/tables", { method: "POST", body: JSON.stringify({
      label: values.get("label"), capacity: Number(values.get("capacity")), area: values.get("area"),
      joinGroup: values.get("joinGroup"), joinable: form.elements.joinable.checked,
    }) });
    form.reset();
    await loadDashboard();
    message("Table added.");
  } catch (error) { message(error.message, true); }
});

document.querySelector("#settings-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const openingHours = {};
  for (const day of ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]) {
    openingHours[day] = {
      lunch: { open: values.get(`${day}-lunch-open`), close: values.get(`${day}-lunch-close`) },
      dinner: { open: values.get(`${day}-dinner-open`), close: values.get(`${day}-dinner-close`) },
    };
  }
  try {
    await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({
      capacity: Number(values.get("capacity")), durationMin: Number(values.get("durationMin")),
      prepMin: Number(values.get("prepMin")),
      preorderDeadlineHours: Number(values.get("preorderDeadlineHours")), openingHours,
    }) });
    await loadDashboard();
    message("Restaurant settings saved.");
  } catch (error) { message(error.message, true); }
});

document.querySelector("#category-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = new FormData(event.currentTarget).get("name");
  try {
    await api("/api/admin/categories", { method: "POST", body: JSON.stringify({ name }) });
    event.currentTarget.reset();
    await loadDashboard();
    message("Menu category added.");
  } catch (error) { message(error.message, true); }
});

document.querySelector("#menu-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const rawPrice = values.get("price");
  try {
    const wasEditing = Boolean(editingItemId);
    await api(editingItemId ? `/api/admin/items/${editingItemId}` : "/api/admin/items", {
      method: editingItemId ? "PUT" : "POST",
      body: JSON.stringify({
        categoryId: values.get("categoryId"), name: values.get("name"),
        priceCents: rawPrice === "" ? null : Math.round(Number(rawPrice) * 100),
        description: values.get("description"), ingredients: values.get("ingredients"),
        allergens: values.get("allergens"), portion: values.get("portion"),
        pieces: values.get("pieces") ? Number(values.get("pieces")) : null, photoUrl: values.get("photoUrl"),
      }),
    });
    form.querySelector("button[type=submit]").textContent = "Add menu item";
    editingItemId = null;
    form.reset();
    await loadDashboard();
    message(wasEditing ? "Menu item updated." : "Menu item added.");
  } catch (error) { message(error.message, true); }
});

document.addEventListener("click", async (event) => {
  const saveButton = event.target.closest("[data-save-booking]");
  const hideButton = event.target.closest("[data-hide-item]");
  const saveTableButton = event.target.closest("[data-save-table]");
  const deleteTableButton = event.target.closest("[data-delete-table]");
  const editItemButton = event.target.closest("[data-edit-item]");
  const submitSharedButton = event.target.closest("[data-submit-shared]");
  try {
    if (saveButton) {
      const id = saveButton.dataset.saveBooking;
      const status = document.querySelector(`[data-status="${CSS.escape(id)}"]`).value;
      const selectedTables = [...document.querySelector(`[data-tables="${CSS.escape(id)}"]`).selectedOptions].map((option) => option.value);
      await api(`/api/admin/bookings/${id}`, { method: "PATCH", body: JSON.stringify({ status, tableIds: selectedTables }) });
      await loadDashboard();
      message(`Reservation ${id} updated.`);
    }
    if (hideButton) {
      await api(`/api/admin/items/${hideButton.dataset.hideItem}`, { method: "DELETE" });
      await loadDashboard();
      message("Menu item hidden from customers.");
    }
    if (editItemButton) {
      const item = data.menu.find((entry) => entry.id === editItemButton.dataset.editItem);
      if (item) {
        const form = document.querySelector("#menu-form");
        form.elements.categoryId.value = item.category_id;
        form.elements.name.value = item.name;
        form.elements.price.value = item.price_cents == null ? "" : (item.price_cents / 100).toFixed(2);
        form.elements.description.value = item.description || "";
        form.elements.ingredients.value = item.ingredients || "";
        form.elements.allergens.value = item.allergens || "";
        form.elements.portion.value = item.portion || "";
        form.elements.pieces.value = item.pieces || "";
        form.elements.photoUrl.value = item.photo_url || "";
        form.querySelector("button[type=submit]").textContent = "Save menu item";
        editingItemId = item.id;
        form.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
    if (saveTableButton) {
      const id = saveTableButton.dataset.saveTable;
      const field = (name) => document.querySelector(`[data-table-${name}="${CSS.escape(id)}"]`);
      await api(`/api/admin/tables/${id}`, { method: "PUT", body: JSON.stringify({
        label: field("label").value, capacity: Number(field("capacity").value),
        area: field("area").value, joinGroup: field("group").value,
        joinable: field("joinable").checked, enabled: field("enabled").checked,
      }) });
      await loadDashboard();
      message("Table settings saved.");
    }
    if (deleteTableButton) {
      await api(`/api/admin/tables/${deleteTableButton.dataset.deleteTable}`, { method: "DELETE" });
      await loadDashboard();
      message("Table removed.");
    }
    if (submitSharedButton) {
      await api(`/api/admin/shared-orders/${submitSharedButton.dataset.submitShared}/submit`, { method: "POST" });
      await loadDashboard();
      message("Group food order closed and submitted to the restaurant team.");
    }
  } catch (error) { message(error.message, true); }
});

