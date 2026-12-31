"use strict";

(() => {
  // Only real pages, not frames or raw images/XML.
  if (window.top !== window || !(document.documentElement instanceof HTMLHtmlElement)) return;

  const HOST = "crunch-list-reminder";
  document.querySelectorAll(HOST).forEach((el) => el.remove()); // left over from a reload
  const host = document.createElement(HOST);
  host.style.cssText =
    "all:initial!important;position:fixed!important;right:18px!important;bottom:18px!important;z-index:2147483647!important;display:none!important";
  const root = host.attachShadow({ mode: "closed" });

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  const style = el("style");
  style.textContent = `
    .card { position:relative; width:min(280px, calc(100vw / var(--scale) - 36px)); border-radius:9px; background:#fff; border:1px solid #d9d5c9;
      color:#1d1a12; font:9.5px/1.35 system-ui, sans-serif; box-shadow:0 1px 2px #0004, 0 4px 14px #0003; }
    button { all:unset; box-sizing:border-box; cursor:pointer; }
    button:focus-visible { outline:2px solid #1d1a12; outline-offset:-2px; border-radius:9px; }
    .list { max-height:min(236px, 60vh / var(--scale)); overflow-y:auto; overscroll-behavior:contain; padding:5px 30px 5px 9px; }
    .row { display:grid; grid-template-columns:36px 18px 1fr; align-items:start; }
    .day { padding-top:2px; }
    .tick { display:flex; padding:2.5px 6px 2.5px 0; cursor:pointer; }
    input { all:unset; box-sizing:border-box; width:12px; height:12px; border:1.5px solid #6a665a; border-radius:3.5px;
      display:grid; place-content:center; cursor:pointer; }
    .tick:hover input { border-color:#1d1a12; }
    input:checked { background:#ffc53d; border-color:#ffc53d; }
    input:checked::after { content:""; width:3px; height:6px; border:solid #1d1a12; border-width:0 1.5px 1.5px 0;
      transform:translateY(-.5px) rotate(45deg); }
    input:focus-visible { outline:2px solid #1d1a12; outline-offset:1px; }
    .title { padding:2px 0; overflow-wrap:anywhere; }
    .done .title { text-decoration:line-through; color:#6a665a; }
    .day { white-space:nowrap; }
    .soon .day { color:#8f5b00; font-weight:650; }
    .late .day { color:#b3261e; font-weight:650; }
    .hide { position:absolute; top:0; right:12px; padding:4px 6px; font-size:13px; line-height:1; opacity:.7; }
    .hide:hover { opacity:1; }
    .circle { position:relative; width:30px; height:30px; border-radius:50%; background:#ffc53d; display:grid; place-content:center;
      box-shadow:0 1px 2px #0003, 0 3px 10px #0003; }
    .circle:hover { background:#ffb81a; }
    .circle:focus-visible { border-radius:50%; }
    .circle::after { content:""; width:6px; height:11px; border:solid #1d1a12; border-width:0 2.5px 2.5px 0;
      transform:translateY(-1.5px) rotate(45deg); }
    .badge { position:absolute; top:-5px; right:-5px; min-width:16px; height:16px; padding:0 4px; box-sizing:border-box;
      border-radius:8px; background:#d92d20; color:#fff; font:700 10px/16px system-ui, sans-serif; text-align:center; }
    [hidden] { display:none !important; }
    @media print { .card, .circle { display:none; } }`;
  const card = el("div", "card");
  const list = el("div", "list");
  const hide = el("button", "hide", "×");
  hide.title = "Shrink to a circle";
  hide.setAttribute("aria-label", hide.title);
  const circle = el("button", "circle");
  circle.title = "Show the list";
  const badge = el("span", "badge");
  circle.append(badge);
  card.append(list, hide);
  root.append(style, card, circle);

  hide.addEventListener("click", () => browser.storage.local.set({ collapsed: true }));
  circle.addEventListener("click", () => browser.storage.local.set({ collapsed: false }));

  const show = (on) => host.style.setProperty("display", on ? "block" : "none", "important");

  function makeRow(item, label, today) {
    const row = el("div", `row ${item.late ? "late" : item.day === today ? "soon" : ""} ${item.done ? "done" : ""}`);
    const tick = el("label", "tick");
    const box = el("input");
    box.type = "checkbox";
    box.checked = item.done;
    box.dataset.key = item.key;
    box.setAttribute("aria-label", item.title);
    box.addEventListener("change", () => Crunch.setDone(item.key, box.checked));
    tick.append(box);
    const title = el("button", "title", item.title);
    title.title = "Open the full list";
    title.addEventListener("click", () => browser.runtime.sendMessage("open-list"));
    row.append(el("span", "day", label), tick, title);
    return row;
  }

  async function render() {
    const state = await browser.storage.local.get(Crunch.DEFAULTS);
    const today = Crunch.iso();
    const items = Crunch.upcoming(state, today);
    if (!state.overlayOn || !items.some((i) => !i.done)) return show(false);
    card.hidden = state.collapsed;
    circle.hidden = !state.collapsed;
    const due = Crunch.countToday(state, today); // late tasks count too
    badge.textContent = due;
    badge.hidden = !due;
    circle.setAttribute("aria-label", due ? `Show the list, ${due} due today` : "Show the list");
    show(true);
    if (Crunch.updateInPlace(list, items, today)) return;
    const labels = items.map((i) => Crunch.dayLabel(i, today));
    const focused = root.activeElement?.dataset.key;
    const scroll = list.scrollTop;
    // Each day is named once, on its first line.
    list.replaceChildren(...items.map((i, n) => makeRow(i, labels[n] === labels[n - 1] ? "" : labels[n], today)));
    list.scrollTop = scroll;
    if (focused) list.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  // Cancel out the page's zoom so the overlay is the same size on every site.
  const SIZE = 1.4;
  function fitZoom(zoom) {
    host.style.setProperty("zoom", SIZE / zoom, "important");
    host.style.setProperty("--scale", SIZE / zoom);
  }
  const askZoom = () => browser.runtime.sendMessage("get-zoom").then(fitZoom, () => fitZoom(1));
  browser.runtime.onMessage.addListener((m) => {
    if (m.zoom) fitZoom(m.zoom);
  });
  window.addEventListener("pageshow", (e) => e.persisted && askZoom());

  document.documentElement.append(host);
  askZoom().then(render);
  browser.storage.onChanged.addListener(render);
  document.addEventListener("visibilitychange", () => document.hidden || render());
  setInterval(() => document.hidden || render(), 60e3); // the date changes at midnight
})();
