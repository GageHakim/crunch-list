// The long-range timeline. Only the list page loads this, never the overlay.
"use strict";

const Timeline = (() => {
  const ZOOM = { min: 3, start: 8, max: 40 };
  let PX = Number(localStorage.getItem("dayWidth")) || ZOOM.start; // width of a day
  const SIDE = 104; // width of the track names
  const LANE = { min: 20, max: 26 }; // height of a line of items; shrinks to fit the window
  const DOCK = 26; // height of a pinned line, same as in the CSS
  const SURE = { fixed: "Date is set", approx: "Rough date", if: "Only if an earlier step goes well" };
  // One color per track, in the order the tracks first appear. Red is left for "late" and "today".
  const COLORS = ["#ffc53d", "#86d08c", "#85b9f7", "#bda6f5", "#62cfc6", "#f59cc6", "#f3a572", "#b9c95a"];
  const key = Crunch.timelineKey;
  const start = (t) => t.date || t.from;
  const end = (t) => t.date || t.to;
  const daysBetween = (a, b) => Math.round((Crunch.parse(b) - Crunch.parse(a)) / 864e5);
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  const pen = document.createElement("canvas").getContext("2d");
  pen.font = "600 12.5px system-ui, sans-serif";

  let selected = null; // id the user clicked; otherwise the next thing due
  let latest = null; // the state last drawn
  let drawn = null;
  let origin = null; // first day on the axis

  const x = (iso) => SIDE + daysBetween(origin, iso) * PX;
  const nowX = () => {
    const d = new Date();
    return x(Crunch.iso(d)) + ((d.getHours() * 60 + d.getMinutes()) / 1440) * PX;
  };

  const isLate = (t, done, today) => t.sure === "fixed" && !t.wait && !done[key(t)] && end(t) < today;

  function when(t) {
    if (t.when) return t.when;
    return t.date ? shortDate(t.date) : `${shortDate(t.from)} to ${shortDate(t.to)}`;
  }

  function countdown(t, today) {
    const toStart = daysBetween(today, start(t));
    const toEnd = daysBetween(today, end(t));
    const about = t.sure === "fixed" ? "" : "about ";
    if (toEnd < 0) return `${plural(-toEnd, "day")} ago`;
    if (toStart > 0) return `${t.date ? "" : "starts "}in ${about}${plural(toStart, "day")}`;
    if (toEnd === 0) return t.date ? "today" : "last day";
    return `now, ${about}${plural(toEnd, "day")} left`;
  }

  function monthsAxis(last) {
    const out = [];
    const d = Crunch.parse(origin);
    for (let iso = origin; iso < last; ) {
      const label = Crunch.parse(iso).toLocaleDateString("en-US", { month: "long" });
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      const next = Crunch.iso(d);
      const m = el("div", "month");
      m.style.left = `${x(iso)}px`;
      m.style.width = `${(Math.min(x(next), x(last)) - x(iso))}px`;
      if (pen.measureText(label).width + 10 < parseFloat(m.style.width)) m.append(el("span", "", label));
      out.push(m);
      iso = next;
    }
    // Zoomed in far enough, name the start of each week too.
    if (PX >= 12) {
      for (let w = origin; w < last; w = Crunch.addDays(w, 7)) {
        const s = el("span", "weekStart", shortDate(w));
        s.style.left = `${x(w)}px`;
        out.push(s);
      }
    }
    return out;
  }

  // One column a week: how many unfinished things are going on in it.
  function weekLoad(items, done, last, colorOf) {
    const strip = el("div", "load");
    strip.append(el("div", "side", "Things going on each week"));
    const weeks = [];
    for (let w = origin; w < last; w = Crunch.addDays(w, 7)) {
      const until = Crunch.addDays(w, 6);
      const on = items.filter((t) => !done[key(t)] && start(t) <= until && end(t) >= w);
      const maybe = on.filter((t) => t.sure === "if").length;
      on.sort((a, b) => colorOf.get(b.track).order - colorOf.get(a.track).order); // same order as the rows
      weeks.push({ w, on, total: on.length, maybe });
    }
    const max = Math.max(1, ...weeks.map((k) => k.total));
    for (const { w, on, total, maybe } of weeks) {
      if (!total) continue;
      const bar = el("div", "week");
      bar.style.left = `${x(w) + 1}px`;
      bar.style.width = `${7 * PX - 2}px`;
      bar.title = `Week of ${shortDate(w)}: ${plural(total, "thing")}${maybe ? `, ${maybe} of them only if` : ""}`;
      bar.append(el("span", "", String(total)));
      for (const t of on.reverse()) {
        const part = el("i", t.sure === "if" ? "maybe" : "");
        part.style.height = `${36 / max}px`;
        part.style.setProperty("--c", colorOf.get(t.track).color);
        bar.append(part);
      }
      strip.append(bar);
    }
    return strip;
  }

  function track(name, color, items, state, today, chosen) {
    const row = el("div", "track");
    row.style.setProperty("--c", color);
    const side = el("div", "side", name);
    const lanes = [];
    row.append(side);
    const related = new Set([chosen?.id, ...(chosen?.after || [])]);
    for (const t of [...items].sort((a, b) => start(a).localeCompare(start(b)))) {
      const point = start(t) === end(t);
      const left = x(start(t));
      const width = (daysBetween(start(t), end(t)) + 1) * PX;
      const words = pen.measureText(t.title).width + 20;
      const spill = !point && words > width; // too short to hold its name: a slim bar with the name beside it
      let lane = lanes.findIndex((edge) => edge <= left);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = left + (point ? words + 8 : spill ? width + words : width) + 8;

      const isDone = !!state.done[key(t)];
      const b = el("button", ["item", t.sure, point ? "point" : "span", spill && "spill", isDone && "done", isLate(t, state.done, today) && "late",
        chosen?.id === t.id && "chosen", (related.has(t.id) || t.after?.includes(chosen?.id)) && "related"].filter(Boolean).join(" "));
      b.style.left = `${left}px`;
      b.style.top = `calc(6px + ${lane} * var(--lane))`;
      b.style.width = `${width}px`;
      b.dataset.id = t.id;
      b.setAttribute("aria-label", `${t.title}, ${when(t)}, ${SURE[t.sure]}${isDone ? ", done" : ""}`);
      b.setAttribute("aria-pressed", String(chosen?.id === t.id));
      b.append(el("i", "shape"), el("span", "name", t.title));
      b.addEventListener("click", () => {
        selected = selected === t.id ? null : t.id; // click again to let go
        draw(state);
      });
      row.append(b);
    }
    row.style.height = `max(46px, 10px + ${lanes.length} * var(--lane))`;
    row.dataset.track = name;
    return row;
  }

  function tick(t, state) {
    const box = el("input");
    box.type = "checkbox";
    box.checked = !!state.done[key(t)];
    box.dataset.tick = t.id;
    box.addEventListener("change", () => {
      selected = t.date || t.from ? t.id : selected;
      Crunch.setDone(key(t), box.checked);
    });
    return box;
  }

  function detail(t, state, today, items, colorOf) {
    const box = $("detail");
    if (!t) return box.replaceChildren();
    const label = el("label", state.done[key(t)] ? "done" : "");
    label.append(tick(t, state), el("span", "title", t.title));
    const late = isLate(t, state.done, today);
    const facts = el("p", late ? "facts late" : "facts");
    facts.append(el("b", "", countdown(t, today)), ` · ${when(t)} · ${SURE[t.sure]}`);
    const tag = el("span", "tag", t.track);
    tag.style.setProperty("--c", colorOf.get(t.track).color);
    facts.prepend(tag);
    const out = [label, facts];
    if (t.note) out.push(el("p", "", t.note));
    const names = (list) => list.map((i) => i.title).join(", ");
    const before = items.filter((i) => t.after?.includes(i.id));
    const next = items.filter((i) => i.after?.includes(t.id));
    if (before.length) out.push(el("p", "chain", `Depends on: ${names(before)}`));
    if (next.length) out.push(el("p", "chain", `Leads to: ${names(next)}`));
    box.replaceChildren(...out);
  }

  function goToNow(smooth) {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("scroller").scrollTo({ left: nowX() - SIDE - 40, behavior: smooth && !calm ? "smooth" : "instant" });
  }

  function moveNow() {
    $("now").style.left = $("nowTag").style.left = `${nowX()}px`;
    $("past").style.width = `${nowX()}px`;
  }

  // Changes the width of a day while keeping one spot on screen still.
  function zoom(factor, spot) {
    const box = $("scroller");
    const px = Math.min(ZOOM.max, Math.max(ZOOM.min, PX * factor));
    if (px === PX || !latest) return;
    const day = (box.scrollLeft + spot - SIDE) / PX;
    PX = px;
    localStorage.setItem("dayWidth", px);
    draw(latest);
    box.scrollLeft = day * PX + SIDE - spot;
  }

  // The buttons zoom around today if it's in view, otherwise around the middle.
  function zoomButton(factor) {
    const box = $("scroller");
    const today = nowX() - box.scrollLeft;
    zoom(factor, today > SIDE && today < box.clientWidth ? today : (SIDE + box.clientWidth) / 2);
  }

  // Squeeze the rows until they all fit, if they can.
  function fit() {
    if (!latest || $("timeline").hidden) return;
    const box = $("scroller");
    const canvas = $("canvas");
    for (let lane = LANE.max; lane >= LANE.min; lane--) {
      canvas.style.setProperty("--lane", `${lane}px`);
      if (box.scrollHeight <= box.clientHeight) break;
    }
    pin();
  }

  // Rows that are cut off at the bottom are pinned there as one line each, with
  // everything still to come in them, soonest first.
  let pinned = "";
  function pin() {
    const box = $("scroller");
    const rows = [...$("canvas").querySelectorAll(".track")];
    const bottom = box.scrollTop + box.clientHeight;
    let n = 0;
    while (n < rows.length) {
      const last = rows[rows.length - 1 - n];
      if (last.offsetTop + last.offsetHeight <= bottom - n * DOCK + 4) break;
      n++;
    }
    const hidden = rows.slice(rows.length - n);
    const shape = drawn + hidden.map((r) => r.dataset.track).join();
    if (shape === pinned) return;
    pinned = shape;
    const today = Crunch.iso();
    $("dock").hidden = !n;
    $("dock").replaceChildren(...hidden.map((row) => {
      const line = el("div", "pinned");
      line.style.setProperty("--c", row.style.getPropertyValue("--c"));
      line.append(el("span", "side", row.dataset.track));
      const left = latest.timeline
        .filter((t) => t.track === row.dataset.track && start(t) && !latest.done[key(t)] && (end(t) >= today || isLate(t, latest.done, today)))
        .sort((a, b) => end(a).localeCompare(end(b)));
      for (const t of left) {
        const b = el("button", isLate(t, latest.done, today) ? "late" : "", t.title);
        b.append(el("span", "", ` ${t.sure === "if" ? "only if, " : ""}${countdown(t, today)}`));
        b.addEventListener("click", () => show(t));
        line.append(b);
      }
      if (!left.length) line.append(el("span", "none", "Nothing left"));
      return line;
    }));
  }

  // Select an item and bring it into view.
  function show(t) {
    selected = t.id;
    draw(latest);
    const item = $("canvas").querySelector(`[data-id="${CSS.escape(t.id)}"]`);
    const row = item.parentElement;
    const box = $("scroller");
    const below = [...$("canvas").querySelectorAll(".track")].filter((r) => r.offsetTop > row.offsetTop).length;
    box.scrollTo({
      left: item.offsetLeft - SIDE - 40,
      top: Math.max(box.scrollTop, row.offsetTop + row.offsetHeight + below * DOCK - box.clientHeight),
    });
    item.focus({ preventScroll: true });
  }

  function letGo() {
    if (!selected) return;
    selected = null;
    draw(latest);
  }

  function draw(state) {
    latest = state;
    const today = Crunch.iso();
    const all = state.timeline;
    const items = all.filter(start);
    $("timeline").hidden = !all.length;
    document.body.classList.toggle("wide", !!all.length);
    if (!all.length) return;

    const done = Object.fromEntries(all.map((t) => [t.id, state.done[key(t)]]));
    const shape = JSON.stringify([today, all, done, selected, PX]);
    if (shape === drawn) return moveNow();
    const newDay = !drawn || JSON.parse(drawn)[0] !== today;
    drawn = shape;

    const active = document.activeElement?.dataset || {};
    const focused = active.id ? `[data-id="${CSS.escape(active.id)}"]` : active.tick ? `[data-tick="${CSS.escape(active.tick)}"]` : null;

    // The axis starts on a Monday at least two weeks back.
    const first = [today, ...items.map(start)].sort()[0];
    origin = Crunch.addDays(first, -14);
    origin = Crunch.addDays(origin, -((Crunch.parse(origin).getDay() + 6) % 7));
    const last = Crunch.addDays([today, ...items.map(end)].sort().pop(), 45);

    const next = items
      .filter((t) => !state.done[key(t)] && t.sure !== "if" && (end(t) >= today || isLate(t, state.done, today)))
      .sort((a, b) => end(a).localeCompare(end(b)))[0];
    const picked = items.find((t) => t.id === selected);
    const names = [...new Set(items.map((t) => t.track))];
    const colorOf = new Map(names.map((n, order) => [n, { order, color: COLORS[order % COLORS.length] }]));

    const canvas = $("canvas");
    canvas.style.width = `${x(last)}px`;
    const axis = el("div", "axis");
    axis.append(el("div", "side"), ...monthsAxis(last));
    const past = el("div");
    past.id = "past";
    const now = el("div");
    now.id = "now";
    const tag = el("span", "", "Today");
    tag.id = "nowTag";
    axis.append(tag);
    canvas.replaceChildren(axis, weekLoad(items, state.done, last, colorOf),
      ...names.map((n) => track(n, colorOf.get(n).color, items.filter((t) => t.track === n), state, today, picked)), past, now);
    canvas.classList.toggle("picking", !!picked);
    detail(picked || next, state, today, items, colorOf);

    const undated = all.filter((t) => !start(t));
    $("undatedBox").hidden = !undated.length;
    $("undated").replaceChildren(...undated.map((t) => {
      const li = el("li", state.done[key(t)] ? "done" : "");
      const label = el("label");
      const words = el("span");
      words.append(el("span", "title", t.title));
      if (t.note) words.append(el("span", "note", t.note));
      label.append(tick(t, state), words);
      li.append(label);
      return li;
    }));

    moveNow();
    fit();
    if (newDay) goToNow(false);
    if (focused) document.querySelector(focused)?.focus({ preventScroll: true });
  }

  $("zoomIn").addEventListener("click", () => zoomButton(1.5));
  $("zoomOut").addEventListener("click", () => zoomButton(1 / 1.5));
  $("scroller").addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return; // a trackpad pinch arrives as ctrl + wheel
    e.preventDefault();
    const step = Math.max(-30, Math.min(30, e.deltaY));
    const spot = Math.max(SIDE, e.clientX - $("scroller").getBoundingClientRect().left);
    zoom(Math.exp(-step * 0.01), spot);
  }, { passive: false });
  $("scroller").addEventListener("scroll", pin);
  window.addEventListener("resize", fit);
  document.addEventListener("click", (e) => {
    // The path, not the target: a click may already have redrawn what was clicked.
    if (!e.composedPath().some((n) => n.matches?.(".item, #detail, #dock, #timeline header"))) letGo();
  });
  document.addEventListener("keydown", (e) => e.key === "Escape" && letGo());
  $("goNow").addEventListener("click", () => goToNow(true));
  return { draw };
})();
