const form = document.querySelector("#booking-form");
const timeSelect = form.elements.time;
const availabilityNote = document.querySelector("#availability-note");
const preorderContainer = document.querySelector("#preorder-menu");
const menuList = document.querySelector("#menu-list");
const feedback = document.querySelector("#booking-feedback");
const orderTotal = document.querySelector("#order-total");
const arrangementPicker = document.querySelector("#arrangement-picker");
const arrangementSelect = document.querySelector("#table-arrangement");
const arrangementNote = document.querySelector("#arrangement-note");
const bookingSummary = document.querySelector("#booking-summary");
const selectionQuantities = new Map();
const selectionInstructions = new Map();
let menuItems = [];
const isGitHubPages = location.hostname.endsWith(".github.io");
const appBasePath = isGitHubPages ? `/${location.pathname.split("/").filter(Boolean)[0] || ""}` : "";
const apiUrl = (path) => `${appBasePath}${path}`;

const ptTranslations = {
  "Our story": "A nossa história",
  "The experience": "A experiência",
  "Find us": "Localização",
  "Group bookings": "Reservas de grupo",
  "Book a table": "Reservar mesa",
  "FOZ DO DOURO · PORTO": "FOZ DO DOURO · PORTO",
  "A table for": "Uma mesa para",
  "the extraordinary.": "o extraordinário.",
  "Japanese precision, Portuguese soul. An invitation to slow down, gather close and savour the moment.": "Precisão japonesa, alma portuguesa. Um convite para abrandar, estar perto e saborear o momento.",
  "Book your table": "Reserve a sua mesa",
  "Explore our menu": "Explore o menu",
  "GOOD FOOD. GOOD COMPANY.": "BOA COMIDA. BOA COMPANHIA.",
  "ALWAYS A LITTLE WISH.": "SEMPRE UM DESEJO.",
  "SCROLL TO DISCOVER": "DESLIZE PARA DESCOBRIR",
  "A PLACE TO GATHER": "UM LUGAR DE ENCONTRO",
  "SINCE ALWAYS": "DESDE SEMPRE",
  "Where Porto": "Onde o Porto",
  "meets": "se encontra com",
  "Japan.": "o Japão.",
  "On the quiet square of Largo da Igreja da Foz, Wish brings together the generosity of Portuguese hospitality and the art of Japanese cuisine.": "Na tranquila praça do Largo da Igreja da Foz, o Wish combina a hospitalidade portuguesa com a arte da cozinha japonesa.",
  "Come for a long lunch, a lively dinner, or a reason worth celebrating. There is always room at the table.": "Venha para um almoço demorado, um jantar animado ou uma ocasião especial. Há sempre lugar à mesa.",
  "Discover Wish": "Descubra o Wish",
  "YOUR TABLE IS WAITING": "A SUA MESA ESTÁ À ESPERA",
  "Make a": "Faça uma",
  "reservation.": "reserva.",
  "Planning something special? We welcome groups, celebrations and evenings worth remembering.": "Está a planear algo especial? Recebemos grupos, celebrações e noites memoráveis.",
  "When are you joining us?": "Quando nos visita?",
  "Date": "Data",
  "Service": "Serviço",
  "Arrival time": "Hora de chegada",
  "Guests": "Pessoas",
  "Find your kind of seating.": "Escolha o seu lugar.",
  "Seating area": "Zona",
  "No preference": "Sem preferência",
  "Indoor": "Interior",
  "Outdoor": "Exterior",
  "One large table, please": "Uma mesa grande, por favor",
  "Just because": "Sem ocasião especial",
  "Family gathering": "Encontro de família",
  "Birthday": "Aniversário",
  "Business dinner": "Jantar de negócios",
  "Celebration": "Celebração",
  "Private dinner": "Jantar privado",
  "Other group event": "Outro evento de grupo",
  "Seating request": "Preferência de lugar",
  "Tables together, a quieter area, or anything else we should know?": "Mesas juntas, uma zona mais tranquila ou outra preferência?",
  "Something delicious, in advance.": "Algo delicioso, antes de chegar.",
  "Browse our menu and add any dishes you'd like to request. Your choices are saved with the reservation for the team to review.": "Consulte o menu e adicione os pratos que pretende pedir. As suas escolhas ficam associadas à reserva para a equipa analisar.",
  "And who shall we look for?": "Quem devemos procurar?",
  "Full name": "Nome completo",
  "Email address": "Endereço de email",
  "Phone number": "Número de telefone",
  "Country": "País",
  "Lunch": "Almoço",
  "Dinner": "Jantar",
  "Choose date first": "Escolha primeiro a data",
  "Choose an arrival time": "Escolha a hora de chegada",
  "No times available": "Sem horários disponíveis",
  "Loading times…": "A carregar horários…",
  "Allergies": "Alergias",
  "Please tell us about any allergies.": "Indique quaisquer alergias.",
  "Dietary needs": "Necessidades alimentares",
  "Vegetarian, vegan, gluten-related needs, children's meals...": "Vegetariano, vegan, necessidades relacionadas com glúten, refeições para crianças...",
  "Anything else?": "Mais alguma coisa?",
  "A note for our team, or a special celebration?": "Uma nota para a equipa ou uma celebração especial?",
  "We use your details only to manage this reservation. Please let us know about allergies so our team can follow up; menu information is not a guarantee that a dish is allergen-free.": "Utilizamos os seus dados apenas para gerir esta reserva. Informe-nos sobre alergias para a equipa poder acompanhar; a informação do menu não garante que um prato não contenha alergénios.",
  "Request this table": "Pedir esta mesa",
  "MADE TO BE SHARED": "FEITO PARA PARTILHAR",
  "A little taste": "Um sabor",
  "of": "do",
  "Wish.": "Wish.",
  "Thoughtful plates, fresh flavours and a meeting of two food cultures. Our team is preparing the latest approved menu for this page.": "Pratos pensados ao detalhe, sabores frescos e o encontro de duas culturas gastronómicas. A equipa está a preparar o menu aprovado para esta página.",
  "Plan your visit": "Planeie a sua visita",
  "A FEELING, NOT JUST A MEAL": "UMA EXPERIÊNCIA, NÃO APENAS UMA REFEIÇÃO",
  "The": "A experiência do",
  "experience.": "",
  "Food, people and place — all best enjoyed around one table.": "Comida, pessoas e lugar — tudo melhor à volta da mesma mesa.",
  "THE PLACE": "O ESPAÇO",
  "A little corner of Foz.": "Um recanto da Foz.",
  "FROM THE KITCHEN": "DA COZINHA",
  "Made with care.": "Feito com cuidado.",
  "AFTER HOURS": "AO FIM DO DIA",
  "Stay for one more.": "Fique para mais um.",
  "Restaurant photography will be added from official Wish image assets.": "As fotografias oficiais do Wish serão adicionadas quando estiverem disponíveis.",
  "FIND US IN FOZ": "ENCONTRE-NOS NA FOZ",
  "Make your way": "Venha até ao",
  "to": "ao",
  "Opening hours": "Horário",
  "Every day": "Todos os dias",
  "Reserve a table": "Reserve uma mesa",
  "Official website ↗": "Site oficial ↗",
  "Restaurant admin": "Administração",
};

const ptCategories = {
  "Starters": "Entradas", "Soups": "Sopas", "Seafood and fish": "Marisco e peixe",
  "Meat": "Carne", "Temaki": "Temaki", "Hossomaki": "Hossomaki", "Uramaki": "Uramaki",
  "Gunkan": "Gunkan", "Nigiri": "Nigiri", "Sashimi": "Sashimi", "Hot rolls": "Hot rolls",
  "Sushi sets": "Combinados de sushi", "Vegetarian dishes": "Pratos vegetarianos",
  "Children's menu": "Menu infantil", "Desserts": "Sobremesas", "Classic cocktails": "Cocktails clássicos",
  "Signature cocktails": "Cocktails de autor", "Spritz": "Spritz", "Gin cocktails": "Cocktails de gin",
  "Whisky cocktails": "Cocktails de whisky", "Mocktails": "Mocktails", "Soft drinks": "Bebidas sem álcool",
  "Wine and other drinks": "Vinhos e outras bebidas",
};
window.wishLanguage = "en";
window.wishTranslate = (value) => window.wishLanguage === "pt" ? (ptCategories[value] || value) : value;

function setLanguage(language) {
  window.wishLanguage = language;
  document.documentElement.lang = language;
  const reverseTranslations = Object.fromEntries(Object.entries(ptTranslations).map(([english, portuguese]) => [portuguese, english]));
  const translate = (element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const original = node.textContent.trim();
      const translated = language === "pt" ? ptTranslations[original] : reverseTranslations[original];
      if (translated !== undefined) node.textContent = node.textContent.replace(original, translated);
    }
  };
  translate(document.body);
  for (const [selector, translations] of Object.entries({
    'textarea[name="seatingRequest"]': ["Tables together, a quieter area, or anything else we should know?", "Mesas juntas, uma zona mais tranquila ou outra preferência?"],
    'textarea[name="allergies"]': ["Please tell us about any allergies.", "Indique quaisquer alergias."],
  })) {
    const field = document.querySelector(selector);
    if (field) field.placeholder = translations[language === "pt" ? 1 : 0];
  }
  document.querySelector(".language-switch").textContent = language === "pt" ? "EN" : "PT";
  document.querySelector(".language-switch").setAttribute("aria-label", language === "pt" ? "Change language to English" : "Mudar idioma para português");
  document.title = language === "pt" ? "Wish Restaurante & Sushi — Porto" : "Wish Restaurante & Sushi — Porto";
  renderMenu(menuItems);
}

document.querySelector(".language-switch").addEventListener("click", () => {
  setLanguage(window.wishLanguage === "en" ? "pt" : "en");
});

for (let guestCount = 1; guestCount <= 80; guestCount += 1) {
  const option = document.createElement("option");
  option.value = String(guestCount);
  option.textContent = guestCount === 1 ? "1 guest" : `${guestCount} guests`;
  form.elements.guests.append(option);
}
form.elements.date.min = new Date().toISOString().slice(0, 10);
document.querySelector("#year").textContent = String(new Date().getFullYear());

const navToggle = document.querySelector(".nav-toggle");
navToggle.addEventListener("click", () => {
  const nav = document.querySelector(".main-nav");
  const isOpen = nav.classList.toggle("is-open");
  navToggle.setAttribute("aria-expanded", String(isOpen));
});
document.querySelectorAll(".main-nav a").forEach((link) => link.addEventListener("click", () => {
  document.querySelector(".main-nav").classList.remove("is-open");
  navToggle.setAttribute("aria-expanded", "false");
}));

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function formatPrice(cents) {
  return new Intl.NumberFormat("en-PT", { style: "currency", currency: "EUR" }).format(cents / 100);
}

function activeSeating() {
  return {
    area: form.elements.seatingArea.value,
    oneTable: form.elements.oneTable.checked,
  };
}

async function loadAvailability() {
  const { date, service, guests } = form.elements;
  timeSelect.innerHTML = '<option value="">Loading times…</option>';
  availabilityNote.textContent = "Checking the available arrival times…";
  if (!date.value) {
    timeSelect.innerHTML = '<option value="">Choose date first</option>';
    availabilityNote.textContent = "Choose a date and guest count to see available arrival times.";
    return;
  }
  const seating = activeSeating();
  const params = new URLSearchParams({
    date: date.value, service: service.value, guests: guests.value,
    area: seating.area, oneTable: String(seating.oneTable),
  });
  try {
    const response = await fetch(apiUrl(`/api/availability?${params}`));
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not check availability.");
    timeSelect.innerHTML = "";
    if (!result.slots.length) {
      timeSelect.innerHTML = '<option value="">No times available</option>';
      availabilityNote.textContent = "No suitable arrival times are available. Please contact the restaurant directly.";
      return;
    }
    timeSelect.add(new Option("Select an arrival time", ""));
    for (const slot of result.slots) {
      const option = new Option(slot.time, slot.time);
      if (slot.needsManualConfirmation) option.dataset.manual = "true";
      if (slot.arrangements.length) {
        option.dataset.arrangements = JSON.stringify(slot.arrangements);
      }
      timeSelect.add(option);
    }
    renderArrangements();
    availabilityNote.textContent = "Times are checked against the configured capacity and table layout. All requests remain pending until the restaurant confirms.";
  } catch (error) {
    timeSelect.innerHTML = '<option value="">Unavailable</option>';
    availabilityNote.textContent = error.message;
  }
}

function renderArrangements() {
  const selected = timeSelect.selectedOptions[0];
  if (!selected || !selected.value) {
    arrangementPicker.hidden = true;
    return;
  }
  const arrangements = selected.dataset.arrangements ? JSON.parse(selected.dataset.arrangements) : [];
  if (!arrangements.length) {
    arrangementPicker.hidden = true;
    availabilityNote.textContent = selected.dataset.manual === "true"
      ? "No automatic table layout is configured for this group size or seating request. You can still submit a request for the restaurant team to review."
      : "This time is available. The restaurant will confirm the final seating.";
    return;
  }
  arrangementPicker.hidden = false;
  arrangementSelect.innerHTML = arrangements.map((option, index) =>
    `<option value="${index}">${escapeHTML(option.labels.join(" + "))} · seats up to ${escapeHTML(option.capacity)}</option>`).join("");
  arrangementNote.textContent = `${arrangements.length} suitable option${arrangements.length === 1 ? "" : "s"} available. The restaurant will confirm the final seating.`;
  availabilityNote.textContent = "Select the seating arrangement that works best for your group.";
}

function renderMenu(menu) {
  const categories = new Map();
  for (const item of menu) {
    if (!categories.has(item.category)) categories.set(item.category, []);
    categories.get(item.category).push(item);
  }
  if (!categories.size) {
    menuList.innerHTML = '<p class="muted">The restaurant has not published menu items yet. The categories are ready for approved dishes to be added from the admin panel.</p>';
    preorderContainer.innerHTML = '<p class="muted">Pre-orders will be available when approved menu items and prices have been added.</p>';
    return;
  }

  menuList.innerHTML = [...categories.entries()].map(([category, items]) => `
    <details class="menu-category">
      <summary>${escapeHTML(window.wishTranslate(category))}</summary>
      <div class="menu-items">${items.map((item) => `
        <article class="menu-item">
        ${item.photo_url ? `<a class="menu-photo-link" href="${escapeHTML(item.photo_url)}" target="_blank" rel="noreferrer"><img class="menu-photo" src="${escapeHTML(item.photo_url)}" alt="${escapeHTML(item.name)}" loading="lazy"></a>` : ""}
          <div class="menu-item-head"><span>${escapeHTML(item.name)}</span><span>${item.price_cents == null ? "Price on request" : formatPrice(item.price_cents)}</span></div>
          ${item.description ? `<p>${escapeHTML(item.description)}</p>` : ""}
          ${item.ingredients ? `<p class="ingredients"><strong>Ingredients:</strong> ${escapeHTML(item.ingredients)}</p>` : ""}
          ${item.allergens ? `<p class="ingredients"><strong>Allergens:</strong> ${escapeHTML(item.allergens)}</p>` : ""}
          ${item.portion ? `<p class="ingredients">${escapeHTML(item.portion)}${item.pieces ? ` · ${escapeHTML(item.pieces)} pieces` : ""}</p>` : ""}
        </article>`).join("")}</div>
    </details>`).join("");
  preorderContainer.innerHTML = menu.filter((item) => item.price_cents != null).map((item) => `
    <label class="menu-option">
      <span>${escapeHTML(item.name)}<small>${escapeHTML(item.category)} · ${formatPrice(item.price_cents)}</small><small data-line-total="${escapeHTML(item.id)}">Line total · ${formatPrice(0)}</small></span>
      <input type="text" maxlength="500" data-item-instructions="${escapeHTML(item.id)}" placeholder="Special instructions" aria-label="Special instructions for ${escapeHTML(item.name)}">
      <input type="number" min="0" max="100" step="1" value="0" data-item-id="${escapeHTML(item.id)}" aria-label="Quantity of ${escapeHTML(item.name)}">
    </label>`).join("");
  preorderContainer.querySelectorAll("input").forEach((input) => input.addEventListener("input", updateOrderTotal));
  preorderContainer.querySelectorAll("[data-item-instructions]").forEach((input) => input.addEventListener("input", () => {
    selectionInstructions.set(input.dataset.itemInstructions, input.value);
  }));
}

function updateOrderTotal() {
  selectionQuantities.clear();
  let total = 0;
  for (const input of preorderContainer.querySelectorAll("input[data-item-id]")) {
    const quantity = Math.min(100, Math.max(0, Number(input.value) || 0));
    input.value = String(quantity);
    if (quantity) {
      const id = input.dataset.itemId;
      selectionQuantities.set(id, quantity);
      const item = menuItems.find((entry) => entry.id === id);
      total += quantity * item.price_cents;
      preorderContainer.querySelector(`[data-line-total="${CSS.escape(id)}"]`).textContent =
        `Line total · ${formatPrice(quantity * item.price_cents)}`;
    } else {
      preorderContainer.querySelector(`[data-line-total="${CSS.escape(input.dataset.itemId)}"]`).textContent =
        `Line total · ${formatPrice(0)}`;
    }
  }
  orderTotal.hidden = selectionQuantities.size === 0;
  orderTotal.textContent = selectionQuantities.size ? `Pre-order estimate: ${formatPrice(total)}` : "";
  updateBookingSummary();
}

function updateBookingSummary() {
  const date = form.elements.date.value;
  const time = form.elements.time.value;
  if (!date || !time) {
    bookingSummary.hidden = true;
    return;
  }
  const seating = arrangementSelect.selectedOptions[0]?.textContent || "Seating to be arranged by the restaurant";
  bookingSummary.hidden = false;
  bookingSummary.innerHTML = `<strong>Reservation summary</strong><br>
    ${escapeHTML(new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date(`${date}T12:00:00`)))} · ${escapeHTML(time)} · ${escapeHTML(form.elements.guests.value)} guest(s)<br>
    ${escapeHTML(form.elements.service.value === "lunch" ? "Lunch" : "Dinner")} · ${escapeHTML(seating)}
    ${selectionQuantities.size ? `<br>Pre-order estimate · ${escapeHTML(orderTotal.textContent)}` : ""}`;
}

async function loadMenu() {
  if (isGitHubPages) {
    renderMenu([]);
    return;
  }
  try {
    const response = await fetch(apiUrl("/api/menu"));
    const result = await response.json();
    menuItems = result.menu || [];
    renderMenu(menuItems);
  } catch {
    menuList.innerHTML = '<p class="muted">The menu is temporarily unavailable.</p>';
  }
}

async function loadOpeningHours() {
  if (isGitHubPages) return;
  try {
    const response = await fetch(apiUrl("/api/config"));
    const { openingHours } = await response.json();
    const entries = Object.entries(openingHours);
    const dayLabels = entries.map(([day]) => day.charAt(0).toUpperCase() + day.slice(1));
    const groups = new Map();
    entries.forEach(([day, hours], index) => {
      const signature = JSON.stringify(hours);
      if (!groups.has(signature)) groups.set(signature, { days: [], hours });
      groups.get(signature).days.push(dayLabels[index]);
    });
    document.querySelector("#opening-hours").innerHTML = `<h3>${window.wishLanguage === "pt" ? "Horário" : "Opening hours"}</h3>${[...groups.values()].map(({ days, hours }) => `
      <p>${days.length === 7 ? (window.wishLanguage === "pt" ? "Todos os dias" : "Every day") : escapeHTML(days.join(", "))}<br>
      ${window.wishLanguage === "pt" ? "Almoço" : "Lunch"} ${escapeHTML(hours.lunch.open)}–${escapeHTML(hours.lunch.close)}<br>
      ${window.wishLanguage === "pt" ? "Jantar" : "Dinner"} ${escapeHTML(hours.dinner.open)}–${escapeHTML(hours.dinner.close)}</p>`).join("")}`;
  } catch (error) {
    console.error("Could not load the restaurant's opening hours.", error);
  }
}

for (const field of [form.elements.date, form.elements.service, form.elements.guests, form.elements.seatingArea, form.elements.oneTable]) {
  field.addEventListener("change", loadAvailability);
}
for (const field of [form.elements.date, form.elements.service, form.elements.guests]) {
  field.addEventListener("change", updateBookingSummary);
}
timeSelect.addEventListener("change", () => {
  renderArrangements();
  updateBookingSummary();
});
arrangementSelect.addEventListener("change", updateBookingSummary);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  feedback.className = "booking-feedback";
  feedback.textContent = "Sending your request…";
  const data = new FormData(form);
  const selectedTime = timeSelect.selectedOptions[0];
  const availableArrangements = selectedTime?.dataset.arrangements ? JSON.parse(selectedTime.dataset.arrangements) : [];
  const payload = {
    customerName: data.get("customerName"),
    email: data.get("email"),
    phone: data.get("phone"),
    country: data.get("country"),
    date: data.get("date"),
    service: data.get("service"),
    time: data.get("time"),
    guests: Number(data.get("guests")),
    seatingArea: data.get("seatingArea"),
    oneTable: form.elements.oneTable.checked,
    eventType: data.get("eventType"),
    groupName: data.get("groupName"),
    budgetPerPersonCents: data.get("budgetPerPerson") === "" ? null : Math.round(Number(data.get("budgetPerPerson")) * 100),
    seatingRequest: data.get("seatingRequest"),
    allergies: data.get("allergies"),
    dietaryRequirements: data.get("dietaryRequirements"),
    specialRequests: data.get("specialRequests"),
    orderMode: data.get("orderMode"),
    order: [...selectionQuantities].map(([menuItemId, quantity]) => ({
      menuItemId, quantity, instructions: selectionInstructions.get(menuItemId) || "",
    })),
  };
  if (availableArrangements.length) {
    payload.tableIds = availableArrangements[Number(arrangementSelect.value) || 0].tableIds;
  }
  try {
    const response = await fetch(apiUrl("/api/bookings"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "The reservation request could not be sent.");
    feedback.className = "booking-feedback success";
    feedback.textContent = `${result.message} Your reference is ${result.reference}. Please keep it for your records.`;
    if (result.sharedOrder) {
      feedback.append(document.createElement("br"));
      const share = document.createElement("a");
      share.href = result.sharedOrder.shareUrl;
      share.textContent = "Share the guest food selection link";
      share.target = "_blank";
      share.rel = "noreferrer";
      const manage = document.createElement("a");
      manage.href = result.sharedOrder.manageUrl;
      manage.textContent = "Open your group order summary";
      manage.target = "_blank";
      manage.rel = "noreferrer";
      feedback.append(share, document.createTextNode(" · "), manage);
    }
    form.reset();
    form.elements.date.min = new Date().toISOString().slice(0, 10);
    for (const input of preorderContainer.querySelectorAll("input[type=number]")) input.value = "0";
    for (const input of preorderContainer.querySelectorAll("[data-item-instructions]")) input.value = "";
    selectionQuantities.clear();
    selectionInstructions.clear();
    updateOrderTotal();
    await loadAvailability();
  } catch (error) {
    feedback.className = "booking-feedback error";
    feedback.textContent = error.message;
  }
});

if (isGitHubPages) {
  const notice = document.createElement("p");
  notice.className = "availability-note pages-preview-note";
  notice.textContent = "This is a static GitHub Pages preview. Live table availability and reservations run on the restaurant's booking server and are not enabled on this preview. Please call +351 912 375 313 to book.";
  availabilityNote.replaceWith(notice);
  form.querySelectorAll("input, select, textarea, button").forEach((control) => { control.disabled = true; });
  notice.setAttribute("role", "status");
  preorderContainer.innerHTML = '<p class="muted">Pre-orders are available on the live booking site after the restaurant connects its approved menu.</p>';
}

loadMenu();
loadOpeningHours();
