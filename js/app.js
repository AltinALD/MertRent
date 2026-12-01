/* Change phone, WhatsApp, and email before the site goes live. */
const CONFIG = {
  phoneDisplay: "+389 70 000 000",
  phoneTel: "+38970000000",
  whatsapp: "38970000000",
  email: "hello@mertrent.mk",
  mkdPerEur: 61.5,
  kmPerDay: 300
};

const state = {
  lang: "en",
  filter: "all",
  carId: "",
  pickupDate: "",
  pickupTime: "10:00",
  returnDate: "",
  returnTime: "10:00"
};

let lastBooking = null;
let ready = false;

const $ = (id) => document.getElementById(id);

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function t(key) {
  const read = (lang) => key.split(".").reduce((node, part) => (node && node[part] != null ? node[part] : null), I18N[lang]);
  const value = read(state.lang);
  if (typeof value === "string") return value;
  const fallback = read("en");
  return typeof fallback === "string" ? fallback : key;
}

function eur(amount) {
  return "€" + amount;
}

function mkd(amount) {
  const n = Math.round(amount * CONFIG.mkdPerEur);
  const num = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return num + (state.lang === "mk" ? " ден" : " MKD");
}

function isoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + d;
}

function parseISO(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function daysBetween(start, end) {
  const a = parseISO(start);
  const b = parseISO(end);
  if (!a || !b) return 0;
  const diff = Math.round((b - a) / 86400000);
  if (diff < 0) return 0;
  return diff === 0 ? 1 : diff;
}

function tripDays() {
  return daysBetween(state.pickupDate, state.returnDate);
}

function dayWord(n) {
  if (state.lang === "tr") return "gün";
  if (state.lang === "mk") return n % 10 === 1 && n % 100 !== 11 ? "ден" : "дена";
  return n === 1 ? "day" : "days";
}

function carsWord(n) {
  if (state.lang === "tr") return n + " araç";
  if (state.lang === "mk") return n === 1 ? "1 возило" : n + " возила";
  return n + (n === 1 ? " car" : " cars");
}

function seatsLabel(n) {
  if (state.lang === "tr") return n + " koltuk";
  if (state.lang === "mk") return n + " седишта";
  return n + (n === 1 ? " seat" : " seats");
}

function bagsLabel(n) {
  if (state.lang === "tr") return n + " bavul";
  if (state.lang === "mk") return n === 1 ? "1 куфер" : n + " куфери";
  return n + (n === 1 ? " bag" : " bags");
}

function getCar(id) {
  const wanted = id == null ? state.carId : id;
  return CARS.find((car) => car.id === wanted) || null;
}

function cheapest() {
  return Math.min(...CARS.map((car) => car.price));
}

function visibleCars() {
  return CARS.filter((car) => {
    if (state.filter === "all") return true;
    if (state.filter === "auto") return car.trans === "auto";
    return car.cat === state.filter;
  }).sort((a, b) => a.price - b.price);
}

function photoSrc(path) {
  return "https://images.weserv.nl/?url=" + encodeURIComponent(path) + "&w=960&q=72&output=jpg";
}

function carCard(car) {
  const on = car.id === state.carId;
  return `<article class="car${on ? " is-on" : ""}" data-id="${car.id}">
    <div class="shot">
      <img src="${esc(photoSrc(car.img))}" alt="${esc(car.name)}" width="960" height="640" loading="lazy" decoding="async">
      <div class="shot-top">
        <span class="chip">${esc(t("fleet." + car.cat))}</span>
        ${on ? `<span class="chip chip-on">${esc(t("fleet.selected"))}</span>` : ""}
      </div>
      <p class="shot-price">${eur(car.price)} <small>/ ${esc(dayWord(1))}</small></p>
    </div>
    <div class="car-body">
      <h3>${esc(car.name)}</h3>
      <p class="sub">${esc(t("book.similar"))} · ${esc(mkd(car.price))}</p>
      <ul class="meta">
        <li>${esc(seatsLabel(car.seats))}</li>
        <li>${esc(bagsLabel(car.bags))}</li>
        <li>${esc(t(car.trans === "auto" ? "spec.auto" : "spec.manual"))}</li>
        <li>${esc(t("spec." + car.fuel))}</li>
      </ul>
      <p class="fine">${esc(t("fleet.age").replace("{n}", String(car.minAge)))} · ${esc(t("fleet.deposit"))} ${eur(car.deposit)}</p>
      <button type="button" class="btn btn-dark btn-block" data-book="${car.id}">${esc(t("fleet.book"))}</button>
    </div>
  </article>`;
}

function renderFleet() {
  document.querySelectorAll("[data-filter]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.getAttribute("data-filter") === state.filter ? "true" : "false");
  });
  const list = visibleCars();
  $("fleetCount").textContent = carsWord(list.length);
  $("fleetGrid").innerHTML = list.length
    ? list.map(carCard).join("")
    : `<p class="empty">${esc(t("fleet.empty"))}</p>`;
}

function fillSelect(id) {
  const el = $(id);
  const options = [`<option value="">${esc(t("book.carPh"))}</option>`].concat(
    CARS.slice().sort((a, b) => a.price - b.price).map((car) =>
      `<option value="${car.id}">${esc(car.name)} — ${eur(car.price)}</option>`
    )
  );
  el.innerHTML = options.join("");
  el.value = state.carId || "";
}

function estimateHTML(full) {
  const days = tripDays();
  if (days < 1) {
    return `<p class="estimate-price">${esc(t("form.badDates"))}</p>`;
  }
  const car = getCar();
  if (!car) {
    return `<p class="estimate-kicker">${esc(t("book.from"))}</p>
      <p class="estimate-price">${eur(cheapest())} <small style="font-size:.85rem;font-weight:700;color:#5c6b7a">/ ${esc(dayWord(1))}</small></p>
      <p class="estimate-sub">${esc(t("book.pickCar"))}</p>`;
  }
  const total = car.price * days;
  let html = `<p class="estimate-kicker">${esc(t("book.total"))}</p>
    <p class="estimate-price">${eur(total)}</p>
    <p class="estimate-sub">${eur(car.price)} × ${days} ${esc(dayWord(days))} · ${esc(mkd(total))}</p>
    <p class="estimate-note">${esc(t("book.rule"))}</p>`;
  if (full) {
    html += `<p class="estimate-note">${esc(t("fleet.deposit"))} ${eur(car.deposit)} · ${esc(t("fleet.excess"))} ${eur(car.excess)}</p>`;
    html += `<p class="estimate-note">${esc(t("fleet.km").replace("{n}", String(CONFIG.kmPerDay)))}</p>`;
    html += `<p class="estimate-note">${esc(t("book.depositNote"))}</p>`;
  }
  return html;
}

function renderEstimate() {
  const bad = tripDays() < 1;
  [["heroEstimate", false], ["dlgEstimate", true]].forEach(([id, full]) => {
    const el = $(id);
    el.classList.toggle("is-bad", bad);
    el.innerHTML = estimateHTML(full);
  });
}

function renderBar() {
  const car = getCar();
  const days = tripDays();
  if (car && days > 0) {
    $("barText").textContent = eur(car.price * days) + " · " + days + " " + dayWord(days);
  } else {
    $("barText").textContent = t("mobile.from").replace("{price}", eur(cheapest()));
  }
}

function applyMins() {
  const today = isoDate(new Date());
  ["heroPickupDate", "dlgPickupDate"].forEach((id) => {
    $(id).min = today;
  });
  ["heroReturnDate", "dlgReturnDate"].forEach((id) => {
    $(id).min = state.pickupDate || today;
  });
}

function syncInputs() {
  const values = {
    heroPickupDate: state.pickupDate,
    dlgPickupDate: state.pickupDate,
    heroReturnDate: state.returnDate,
    dlgReturnDate: state.returnDate,
    heroPickupTime: state.pickupTime,
    dlgPickupTime: state.pickupTime,
    heroReturnTime: state.returnTime,
    dlgReturnTime: state.returnTime,
    heroCar: state.carId || "",
    dlgCar: state.carId || ""
  };
  Object.entries(values).forEach(([id, value]) => {
    const el = $(id);
    if (el && el.value !== value) el.value = value;
  });
}

function onTripChange() {
  applyMins();
  syncInputs();
  renderEstimate();
  renderBar();
  renderFleet();
}

function applyI18n() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.getAttribute("data-i18n-placeholder"));
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
  });
}

function setMenu(open) {
  const nav = $("nav");
  const burger = $("burger");
  nav.classList.toggle("open", open);
  burger.classList.toggle("is-open", open);
  burger.setAttribute("aria-expanded", open ? "true" : "false");
  burger.setAttribute("aria-label", t(open ? "nav.close" : "nav.menu"));
  document.body.classList.toggle("menu-open", open);
}

function applyLanguage() {
  applyI18n();
  document.documentElement.lang = state.lang;
  document.title = t("meta.title");
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute("content", t("meta.description"));
  $("mapFrame").title = t("airport.mapTitle");
  document.querySelectorAll("[data-set-lang]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.getAttribute("data-set-lang") === state.lang ? "true" : "false");
  });
  const menuOpen = $("nav").classList.contains("open");
  $("burger").setAttribute("aria-label", t(menuOpen ? "nav.close" : "nav.menu"));
  fillSelect("heroCar");
  fillSelect("dlgCar");
  onTripChange();
  const err = $("formError");
  if (err.dataset.key) err.textContent = t(err.dataset.key);
  if (lastBooking && !$("successPane").hidden) paintSuccess();
  try { localStorage.setItem("mertrent-lang", state.lang); } catch (e) { /* ignore */ }
}

function setError(key) {
  const el = $("formError");
  el.dataset.key = key || "";
  el.textContent = key ? t(key) : "";
}

function fail(key, focusId) {
  setError(key);
  const el = $(focusId);
  if (el) {
    el.setAttribute("aria-invalid", "true");
    el.focus();
  }
}

function clearInvalid() {
  document.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
}

function showPane(which) {
  $("formPane").hidden = which !== "form";
  $("successPane").hidden = which !== "success";
}

function openBook(carId) {
  if (carId) state.carId = carId;
  if (ready) {
    clearDriver();
    ready = false;
  }
  showPane("form");
  setError("");
  clearInvalid();
  onTripChange();
  setMenu(false);
  const dlg = $("bookDialog");
  if (!dlg.open) dlg.showModal();
}

function clearDriver() {
  ["driverName", "driverPhone", "driverEmail", "driverFlight", "driverNotes"].forEach((id) => {
    $(id).value = "";
  });
  $("agree").checked = false;
}

function fieldValue(id) {
  return $(id).value.trim();
}

function bookingText(booking) {
  const car = getCar(booking.carId);
  const days = daysBetween(booking.pickupDate, booking.returnDate);
  const total = car ? car.price * days : 0;
  const carLine = car ? car.name + " (" + t("book.similar") + ")" : booking.carId;
  return [
    "Mertrent",
    t("book.reference") + ": " + booking.ref,
    "Lang: " + state.lang.toUpperCase(),
    carLine,
    t("book.place"),
    t("book.pickup") + ": " + booking.pickupDate + " " + booking.pickupTime,
    t("book.return") + ": " + booking.returnDate + " " + booking.returnTime,
    days + " " + dayWord(days) + " · " + eur(total),
    t("book.name") + ": " + booking.name,
    t("book.phone") + ": " + booking.phone,
    t("book.email") + ": " + booking.email,
    t("book.flight") + ": " + (booking.flight || "-"),
    t("book.notes") + ": " + (booking.notes || "-")
  ].join("\n");
}

function paintSuccess() {
  if (!lastBooking) return;
  const text = bookingText(lastBooking);
  $("summaryText").value = text;
  $("refCode").textContent = lastBooking.ref;
  $("sendWa").href = "https://wa.me/" + CONFIG.whatsapp + "?text=" + encodeURIComponent(text);
  $("sendMail").href = "mailto:" + CONFIG.email + "?subject=" + encodeURIComponent("Mertrent " + lastBooking.ref) + "&body=" + encodeURIComponent(text);
}

function persist(booking) {
  try {
    const all = JSON.parse(localStorage.getItem("mertrent-bookings") || "[]");
    all.push(booking);
    localStorage.setItem("mertrent-bookings", JSON.stringify(all));
  } catch (e) { /* ignore */ }
}

function makeRef() {
  return "MRT-" + Math.floor(1000 + Math.random() * 9000);
}

function onSubmit(event) {
  event.preventDefault();
  if (ready) return;
  clearInvalid();
  setError("");
  const name = fieldValue("driverName");
  const phone = fieldValue("driverPhone");
  const email = fieldValue("driverEmail");
  const flight = fieldValue("driverFlight");
  const notes = fieldValue("driverNotes");
  if (tripDays() < 1) return fail("form.badDates", "dlgPickupDate");
  if (!state.carId) return fail("form.chooseCar", "dlgCar");
  if (name.length < 2) return fail("form.needName", "driverName");
  if (phone.replace(/\D/g, "").length < 6) return fail("form.needPhone", "driverPhone");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("form.needEmail", "driverEmail");
  if (!$("agree").checked) return fail("form.needAgree", "agree");

  lastBooking = {
    ref: makeRef(),
    carId: state.carId,
    pickupDate: state.pickupDate,
    pickupTime: state.pickupTime || "10:00",
    returnDate: state.returnDate,
    returnTime: state.returnTime || "10:00",
    name,
    phone,
    email,
    flight,
    notes
  };
  persist(lastBooking);
  ready = true;
  paintSuccess();
  showPane("success");
  $("refCode").focus();
}

function watchTrip(id, key) {
  $(id).addEventListener("change", () => {
    let value = $(id).value;
    if ((key === "pickupTime" || key === "returnTime") && !value) value = "10:00";
    state[key] = value;
    onTripChange();
  });
}

function setContacts() {
  $("phoneText").textContent = CONFIG.phoneDisplay;
  $("waText").textContent = CONFIG.phoneDisplay;
  $("mailText").textContent = CONFIG.email;
  $("callLink").href = "tel:" + CONFIG.phoneTel;
  $("waLink").href = "https://wa.me/" + CONFIG.whatsapp;
  $("mailLink").href = "mailto:" + CONFIG.email;
  const ld = document.querySelector('script[type="application/ld+json"]');
  if (!ld) return;
  try {
    const data = JSON.parse(ld.textContent);
    data.telephone = CONFIG.phoneTel;
    data.email = CONFIG.email;
    ld.textContent = JSON.stringify(data);
  } catch (e) { /* ignore */ }
}

function initialLang() {
  try {
    const saved = localStorage.getItem("mertrent-lang");
    if (saved && I18N[saved]) return saved;
  } catch (e) { /* ignore */ }
  const nav = (navigator.language || "en").toLowerCase();
  if (nav.startsWith("tr")) return "tr";
  if (nav.startsWith("mk")) return "mk";
  return "en";
}

function init() {
  state.lang = initialLang();
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 4);
  state.pickupDate = isoDate(start);
  state.returnDate = isoDate(end);

  [
    ["heroPickupDate", "pickupDate"],
    ["heroPickupTime", "pickupTime"],
    ["heroReturnDate", "returnDate"],
    ["heroReturnTime", "returnTime"],
    ["dlgPickupDate", "pickupDate"],
    ["dlgPickupTime", "pickupTime"],
    ["dlgReturnDate", "returnDate"],
    ["dlgReturnTime", "returnTime"]
  ].forEach(([id, key]) => watchTrip(id, key));

  ["heroCar", "dlgCar"].forEach((id) => {
    $(id).addEventListener("change", () => {
      state.carId = $(id).value;
      onTripChange();
    });
  });

  document.querySelector(".filters").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-filter]");
    if (!btn) return;
    state.filter = btn.getAttribute("data-filter");
    renderFleet();
  });

  $("fleetGrid").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-book]");
    if (btn) {
      openBook(btn.getAttribute("data-book"));
      return;
    }
    const card = event.target.closest(".car");
    if (!card) return;
    state.carId = card.getAttribute("data-id") || "";
    onTripChange();
  });

  document.querySelector(".langs").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-set-lang]");
    if (!btn) return;
    const lang = btn.getAttribute("data-set-lang");
    if (!I18N[lang] || lang === state.lang) return;
    state.lang = lang;
    applyLanguage();
  });

  $("burger").addEventListener("click", () => {
    setMenu(!$("nav").classList.contains("open"));
  });

  $("nav").addEventListener("click", (event) => {
    if (event.target.closest("a")) setMenu(false);
  });

  document.addEventListener("click", (event) => {
    const nav = $("nav");
    if (!nav.classList.contains("open")) return;
    if (nav.contains(event.target) || $("burger").contains(event.target)) return;
    setMenu(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setMenu(false);
  });

  $("navBook").addEventListener("click", () => openBook());
  $("heroBook").addEventListener("click", () => openBook());
  $("barBook").addEventListener("click", () => openBook());
  $("bookForm").addEventListener("submit", onSubmit);
  $("footerTerms").addEventListener("click", () => $("termsDialog").showModal());

  document.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-close]");
    if (!btn) return;
    const dlg = btn.closest("dialog");
    if (dlg) dlg.close();
  });

  $("bookDialog").addEventListener("close", () => {
    if (!ready) return;
    clearDriver();
    ready = false;
    showPane("form");
    setError("");
  });

  $("copyBtn").addEventListener("click", async () => {
    const text = $("summaryText").value;
    try {
      await navigator.clipboard.writeText(text);
      $("copyBtn").textContent = t("book.copied");
      setTimeout(() => { $("copyBtn").textContent = t("book.copy"); }, 1600);
    } catch (e) {
      $("summaryText").focus();
      $("summaryText").select();
    }
  });

  $("shareBtn").hidden = typeof navigator.share !== "function";
  $("shareBtn").addEventListener("click", async () => {
    if (!lastBooking || typeof navigator.share !== "function") return;
    try {
      await navigator.share({ title: "Mertrent " + lastBooking.ref, text: bookingText(lastBooking) });
    } catch (e) { /* dismissed */ }
  });

  const header = document.querySelector(".site-header");
  const updateChrome = () => {
    header.classList.toggle("scrolled", window.scrollY > 4);
    const hero = document.querySelector(".hero");
    document.body.classList.toggle("show-bar", hero.getBoundingClientRect().bottom < 72);
  };
  addEventListener("scroll", updateChrome, { passive: true });
  updateChrome();

  ["driverName", "driverPhone", "driverEmail", "dlgCar", "dlgPickupDate"].forEach((id) => {
    $(id).addEventListener("input", () => $(id).removeAttribute("aria-invalid"));
  });
  $("agree").addEventListener("change", () => $("agree").removeAttribute("aria-invalid"));

  setContacts();
  applyLanguage();
  if (location.hash === "#book") openBook();
}

init();
