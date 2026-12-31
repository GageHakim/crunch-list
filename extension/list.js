"use strict";

function taskRow(item) {
  const li = el("li", item.done ? "row done" : "row");
  const label = el("label");
  const box = el("input");
  box.type = "checkbox";
  box.checked = item.done;
  box.dataset.key = item.key;
  box.addEventListener("change", () => Crunch.setDone(item.key, box.checked));
  const words = el("span");
  words.append(el("span", "title", item.title));
  const note = [item.late && `Was due ${weekday(item.late)}, ${shortDate(item.late)}`, item.note].filter(Boolean).join(". ");
  if (note) words.append(el("span", "note", note));
  label.append(box, words);
  li.append(label);
  return li;
}

function section(cls, heading, sub, items) {
  const s = el("section", `day ${cls}`);
  const h = el("h2", "", heading);
  if (sub) h.append(el("span", "", sub));
  const body = el("div");
  const once = items.filter((i) => !i.daily);
  const daily = items.filter((i) => i.daily);
  for (const [group, name] of [[once, ""], [daily, "Every day"]]) {
    if (!group.length) continue;
    if (name && once.length) body.append(el("p", "sub", name));
    const ul = el("ul");
    ul.append(...group.map(taskRow));
    body.append(ul);
  }
  s.append(h, body);
  return s;
}

// The foldable part under today. It remembers whether it was open.
function generalPart(items) {
  const box = el("details", "general");
  box.open = localStorage.getItem("generalOpen") !== "no";
  box.addEventListener("toggle", () => localStorage.setItem("generalOpen", box.open ? "yes" : "no"));
  const ul = el("ul");
  ul.append(...items.map(taskRow));
  box.append(el("summary", "", "General stuff to do"), ul);
  return box;
}

async function render() {
  const state = await browser.storage.local.get(Crunch.DEFAULTS);
  Timeline.draw(state);
  const today = Crunch.iso();
  const items = Crunch.items(state, today);
  const general = Crunch.generalItems(state, today);
  const upcoming = items.some((i) => !i.done);

  $("headline").textContent = !state.tasks.length ? "No list loaded yet"
    : upcoming ? "Coming up"
    : "Everything is done";

  $("overlayOn").checked = state.overlayOn;
  if (Crunch.updateInPlace($("days"), [...items, ...general], today)) return;

  const focused = document.activeElement?.dataset?.key;
  const out = [];
  const late = items.filter((i) => i.late);
  if (late.length) out.push(section("late", "Late", "", late));
  const days = [...new Set(items.filter((i) => !i.late).map((i) => i.day).concat(general.length ? today : []))].sort();
  for (const day of days) {
    const name = day === today ? "Today" : day === Crunch.addDays(today, 1) ? "Tomorrow" : weekday(day);
    const sub = name === weekday(day) ? shortDate(day) : `${fmt(day, { weekday: "short" })}, ${shortDate(day)}`;
    const part = section(day === today ? "today" : "", name, sub, items.filter((i) => !i.late && i.day === day));
    if (day === today && general.length) part.lastChild.append(generalPart(general));
    out.push(part);
  }
  $("days").replaceChildren(...out);
  if (focused) document.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
}

$("overlayOn").addEventListener("change", (e) =>
  browser.storage.local.set({ overlayOn: e.target.checked, collapsed: false }));
$("load").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const loaded = Crunch.fromFile(JSON.parse(await file.text()));
    await browser.storage.local.set(loaded);
    $("message").textContent = `Loaded ${loaded.tasks.length} tasks${loaded.timeline ? ` and ${loaded.timeline.length} timeline items` : ""}.`;
  } catch (err) {
    $("message").textContent = err instanceof SyntaxError ? "That file isn't valid JSON, so nothing changed." : `${err.message} Nothing changed.`;
  }
});

render();
browser.storage.onChanged.addListener(render);
document.addEventListener("visibilitychange", () => document.hidden || render());
setInterval(render, 60e3);
