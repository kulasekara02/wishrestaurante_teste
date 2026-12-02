const token = new URLSearchParams(location.search).get("token") || "";
const isGitHubPages = location.hostname.endsWith(".github.io");
const appBasePath = isGitHubPages ? `/${location.pathname.split("/").filter(Boolean)[0] || ""}` : "";
const apiUrl = (path) => `${appBasePath}${path}`;
const summaryElement = document.querySelector("#manager-summary");
const messageElement = document.querySelector("#manager-message");
const closeButton = document.querySelector("#submit-order");

const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);
const price = (cents) => new Intl.NumberFormat("en-PT", { style: "currency", currency: "EUR" }).format(cents / 100);

async function loadSummary() {
  if (isGitHubPages) {
    messageElement.textContent = "Shared food order management is available on the live booking server, not this static GitHub Pages preview.";
    return;
  }
  const response = await fetch(apiUrl(`/api/shared-orders/summary?token=${encodeURIComponent(token)}`));
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "This group order link is unavailable.");
  messageElement.textContent = `Reservation ${result.reference} · ${result.date} at ${result.time} · deadline ${new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short" }).format(new Date(result.deadline))}`;
  const remaining = Math.max(0, result.guestsExpected - result.guests.length);
  summaryElement.innerHTML = `<h2>${result.guests.length} of ${result.guestsExpected} guests have chosen their food</h2>
    <p class="muted">${remaining} guest${remaining === 1 ? "" : "s"} still to submit${result.submitted ? " · Order submitted for restaurant review" : ""}</p>
    ${result.guests.length ? `<h3>Guest selections & dietary notes</h3><ul>${result.guests.map((guest) => `<li><strong>${escapeHTML(guest.name)}</strong>${guest.allergies ? `<br>Allergies: ${escapeHTML(guest.allergies)}` : ""}${guest.dietaryRequirements ? `<br>Dietary needs: ${escapeHTML(guest.dietaryRequirements)}` : ""}</li>`).join("")}</ul>` : '<p class="muted">No guest selections yet.</p>'}
    ${result.items.length ? `<div class="admin-scroll"><table class="admin-table"><thead><tr><th>Guest</th><th>Item</th><th>Quantity</th><th>Each</th><th>Instructions</th></tr></thead><tbody>${result.items.map((item) =>
    `<tr><td>${escapeHTML(item.guest_name)}</td><td>${escapeHTML(item.item_name)}</td><td>${escapeHTML(item.quantity)}</td><td>${price(item.unit_price_cents)}</td><td>${escapeHTML(item.instructions)}</td></tr>`).join("")}</tbody></table></div>` : ""}
    <p><strong>Group pre-order total: ${price(result.totalCents)}</strong></p>`;
  summaryElement.hidden = false;
  closeButton.hidden = result.closed;
  closeButton.disabled = false;
}

closeButton.addEventListener("click", async () => {
  closeButton.disabled = true;
  try {
    const response = await fetch(apiUrl("/api/shared-orders/close"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "The group order could not be submitted.");
    messageElement.textContent = "Your food selections are closed and have been submitted to the restaurant team for review.";
    await loadSummary();
  } catch (error) {
    messageElement.textContent = error.message;
    closeButton.disabled = false;
  }
});

loadSummary().catch((error) => { messageElement.textContent = error.message; });
