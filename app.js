const SAMPLE = [
  { id: "s1", label: "Opening float", amount: 8500, type: "in", at: daysAgo(6) },
  { id: "s2", label: "Client cash payment", amount: 3200, type: "in", at: daysAgo(5) },
  { id: "s3", label: "Market run", amount: 486.5, type: "out", at: daysAgo(4) },
  { id: "s4", label: "MTR & buses", amount: 128, type: "out", at: daysAgo(3) },
  { id: "s5", label: "Lunch with team", amount: 312, type: "out", at: daysAgo(2) },
  { id: "s6", label: "ATM top-up", amount: 2000, type: "in", at: daysAgo(1) },
  { id: "s7", label: "Household supplies", amount: 259.8, type: "out", at: daysAgo(0) },
];

const money = new Intl.NumberFormat("en-HK", {
  style: "currency",
  currency: "HKD",
  maximumFractionDigits: 2,
});

const state = {
  entries: loadEntries(),
  filter: "all",
};

const els = {
  balance: document.getElementById("balance-display"),
  inTotal: document.getElementById("in-total"),
  outTotal: document.getElementById("out-total"),
  stream: document.getElementById("stream"),
  form: document.getElementById("entry-form"),
  reset: document.getElementById("reset-sample"),
  chips: [...document.querySelectorAll(".chip")],
};

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(10 + n, 15, 0, 0);
  return d.toISOString();
}

function loadEntries() {
  try {
    const raw = localStorage.getItem("cashboard.entries");
    if (!raw) return structuredClone(SAMPLE);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : structuredClone(SAMPLE);
  } catch {
    return structuredClone(SAMPLE);
  }
}

function saveEntries() {
  localStorage.setItem("cashboard.entries", JSON.stringify(state.entries));
}

function totals() {
  return state.entries.reduce(
    (acc, entry) => {
      if (entry.type === "in") acc.in += entry.amount;
      else acc.out += entry.amount;
      return acc;
    },
    { in: 0, out: 0 }
  );
}

function animateBalance(target) {
  const start = Number(els.balance.dataset.value || 0);
  const diff = target - start;
  const duration = 420;
  const started = performance.now();

  function frame(now) {
    const t = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const value = start + diff * eased;
    els.balance.textContent = money.format(value);
    if (t < 1) requestAnimationFrame(frame);
    else els.balance.dataset.value = String(target);
  }

  requestAnimationFrame(frame);
}

function render() {
  const { in: inflow, out: outflow } = totals();
  const available = inflow - outflow;
  animateBalance(available);
  els.inTotal.textContent = money.format(inflow);
  els.outTotal.textContent = money.format(outflow);

  const visible = state.entries
    .filter((entry) => state.filter === "all" || entry.type === state.filter)
    .sort((a, b) => new Date(b.at) - new Date(a.at));

  els.stream.replaceChildren();

  if (!visible.length) {
    const empty = document.createElement("li");
    empty.textContent = "No entries in this view yet.";
    empty.style.gridTemplateColumns = "1fr";
    els.stream.append(empty);
    return;
  }

  for (const entry of visible) {
    const li = document.createElement("li");
    const title = document.createElement("span");
    title.textContent = entry.label;
    const amount = document.createElement("span");
    amount.className = `amount ${entry.type}`;
    amount.textContent = `${entry.type === "in" ? "+" : "−"}${money.format(entry.amount)}`;
    const meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = new Date(entry.at).toLocaleString("en-HK", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    li.append(title, amount, meta);
    els.stream.append(li);
  }
}

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(els.form);
  const label = String(data.get("label") || "").trim();
  const amount = Number(data.get("amount"));
  const type = data.get("type") === "in" ? "in" : "out";
  if (!label || !(amount > 0)) return;

  state.entries.push({
    id: crypto.randomUUID(),
    label,
    amount,
    type,
    at: new Date().toISOString(),
  });
  saveEntries();
  els.form.reset();
  render();
});

els.chips.forEach((chip) => {
  chip.addEventListener("click", () => {
    state.filter = chip.dataset.filter || "all";
    els.chips.forEach((c) => c.classList.toggle("is-active", c === chip));
    render();
  });
});

els.reset.addEventListener("click", () => {
  state.entries = structuredClone(SAMPLE);
  saveEntries();
  render();
});

render();
