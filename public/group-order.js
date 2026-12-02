const token = new URLSearchParams(location.search).get("token") || "";
const isGitHubPages = location.hostname.endsWith(".github.io");
const appBasePath = isGitHubPages ? `/${location.pathname.split("/").filter(Boolean)[0] || ""}` : "";
const apiUrl = (path) => `${appBasePath}${path}`;
const form = document.querySelector("#guest-order-form");
const intro = document.querySelector("#group-order-intro");
const menu = document.querySelector("#guest-menu");
const message = document.querySelector("#guest-order-message");
const totalElement = document.querySelector("#guest-order-total");
let menuItems = [];

const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);
const price = (cents) => new Intl.NumberFormat("en-PT", { style: "currency", currency: "EUR" }).format(cents / 100);

async function loadGroupOrder() {
  if (isGitHubPages) {
    intro.textContent = "Shared food selection is available on the live booking server, not this static GitHub Pages preview.";
    return;
  }
  const response = await fetch(apiUrl(`/api/shared-orders/info?token=${encodeURIComponent(token)}`));
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "This group ordering link is unavailable.");
  const deadline = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short" })
    .format(new Date(result.deadline));
  intro.textContent = `Reservation ${result.reference} · ${result.date} at ${result.time} · ${result.completed} of ${result.guestsExpected} guests have submitted · Food choices close ${deadline}.`;
  if (result.closed || new Date(result.deadline).getTime() <= Date.now()) {
    intro.textContent += " Group food selection is closed.";
    return;
  }
  if (!result.menu.length) {
    intro.textContent += " The restaurant has not published menu items for pre-order.";
    return;
  }
  menuItems = result.menu;
  menu.innerHTML = result.menu.map((item) => `
    <label class="shared-menu-item">
      <span>${escapeHTML(item.name)}<small>${escapeHTML(item.category)} · ${price(item.price_cents)}</small><small data-line-total="${escapeHTML(item.id)}">Line total · ${price(0)}</small></span>
      <input type="text" maxlength="500" data-notes="${escapeHTML(item.id)}" placeholder="Special instructions" aria-label="Instructions for ${escapeHTML(item.name)}">
      <input type="number" min="0" max="100" step="1" value="0" data-quantity="${escapeHTML(item.id)}" aria-label="Quantity of ${escapeHTML(item.name)}">
    </label>`).join("");
  menu.querySelectorAll("[data-quantity]").forEach((input) => input.addEventListener("input", updateGuestTotal));
  form.hidden = false;
}

function updateGuestTotal() {
  let total = 0;
  for (const input of menu.querySelectorAll("[data-quantity]")) {
    const item = menuItems.find((entry) => entry.id === input.dataset.quantity);
    const quantity = Math.min(100, Math.max(0, Number(input.value) || 0));
    total += quantity * item.price_cents;
    menu.querySelector(`[data-line-total="${CSS.escape(item.id)}"]`).textContent =
      `Line total · ${price(quantity * item.price_cents)}`;
  }
  totalElement.textContent = `Your current food-selection estimate: ${price(total)}`;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.textContent = "Saving your choices…";
  const order = [...form.querySelectorAll("[data-quantity]")].map((input) => ({
    menuItemId: input.dataset.quantity,
    quantity: Math.min(100, Math.max(0, Number(input.value) || 0)),
    instructions: form.querySelector(`[data-notes="${CSS.escape(input.dataset.quantity)}"]`).value,
  })).filter((item) => item.quantity > 0);
  if (!order.length) {
    message.textContent = "Choose at least one menu item.";
    return;
  }
  try {
    const response = await fetch(apiUrl("/api/shared-orders/guest"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        token,
        guestName: form.elements.guestName.value,
        guestEmail: form.elements.guestEmail.value,
        allergies: form.elements.allergies.value,
        dietaryRequirements: form.elements.dietaryRequirements.value,
        order,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Your choices could not be saved.");
    form.reset();
    form.querySelectorAll("[data-quantity]").forEach((input) => { input.value = "0"; });
    updateGuestTotal();
    form.hidden = true;
    message.textContent = `Your food selection has been saved. ${result.completed} of ${result.expected} guests have submitted.`;
    intro.textContent = `Your food selection is saved. ${result.completed} of ${result.expected} guests have submitted.`;
  } catch (error) {
    message.className = "admin-error";
    message.textContent = error.message;
  }
});

loadGroupOrder().catch((error) => { intro.textContent = error.message; });
