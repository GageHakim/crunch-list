// Shared by the background script, the overlay and the list page.
"use strict";

const Crunch = {
  DEFAULTS: { tasks: [], timeline: [], general: [], done: {}, overlayOn: true, collapsed: false },

  iso(d = new Date()) {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  },
  parse(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  },
  addDays(iso, n) {
    const d = Crunch.parse(iso);
    d.setDate(d.getDate() + n);
    return Crunch.iso(d);
  },

  // Returns the task array, or throws an Error with a readable message.
  validate(data) {
    const tasks = data && data.tasks;
    if (!Array.isArray(tasks)) throw new Error('That file has no "tasks" list.');
    const isDate = (s) =>
      typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && Crunch.iso(Crunch.parse(s)) === s;
    const ids = new Set();
    for (const t of tasks) {
      if (!t || !t.id || !t.title) throw new Error("Every task needs an id and a title.");
      if (ids.has(t.id)) throw new Error(`Two tasks share the id "${t.id}".`);
      ids.add(t.id);
      const ok = t.date ? isDate(t.date) : isDate(t.from) && isDate(t.to) && t.from <= t.to;
      if (!ok) throw new Error(`"${t.title}" needs a date like 2026-12-24.`);
    }
    return tasks;
  },

  // What to store from a list file. A file without a "timeline" or "general"
  // leaves the stored one alone. Timeline items without any date are allowed.
  fromFile(data) {
    const tasks = Crunch.validate(data);
    const { timeline, general } = data;
    const out = { tasks };
    if (general !== undefined) {
      if (!Array.isArray(general)) throw new Error('"general" has to be a list.');
      const used = new Set(tasks.map((t) => t.id));
      for (const t of general) {
        if (!t || !t.id || !t.title) throw new Error("Every general item needs an id and a title.");
        if (used.has(t.id)) throw new Error(`Two items share the id "${t.id}".`);
        used.add(t.id);
        if (t.to) Crunch.validate({ tasks: [{ ...t, date: t.to }] });
      }
      out.general = general;
    }
    if (timeline === undefined) return out;
    if (!Array.isArray(timeline)) throw new Error('"timeline" has to be a list.');
    const dated = timeline.filter((t) => t && (t.date || t.from || t.to));
    Crunch.validate({ tasks: dated });
    const ids = new Set();
    for (const t of timeline) {
      if (!t || !t.id || !t.title) throw new Error("Every timeline item needs an id and a title.");
      if (ids.has(t.id)) throw new Error(`Two timeline items share the id "${t.id}".`);
      ids.add(t.id);
    }
    for (const t of dated) {
      if (!t.track) throw new Error(`"${t.title}" needs a track.`);
      if (!["fixed", "approx", "if"].includes(t.sure)) throw new Error(`"${t.title}" needs "sure" to be fixed, approx or if.`);
    }
    for (const t of timeline)
      for (const id of t.after || []) if (!ids.has(id)) throw new Error(`"${t.title}" comes after "${id}", which isn't in the timeline.`);
    return { ...out, timeline };
  },

  // Expands tasks into dated items. Daily tasks give one item per day, each
  // checked off separately. One-time tasks stay until checked, late or not.
  // Missed daily sessions are dropped rather than piling up.
  items(state, today) {
    const out = [];
    for (const t of state.tasks) {
      const from = t.date || t.from;
      const to = t.date || t.to;
      const make = (key, day, late) => {
        const doneOn = state.done[key];
        // Finished on an earlier day: no longer interesting.
        if (doneOn && doneOn < today && day <= today) return;
        out.push({ key, day, late, daily: !!t.daily, title: t.title, note: t.note || "", done: !!doneOn });
      };
      if (t.daily) {
        for (let d = from < today ? today : from; d <= to; d = Crunch.addDays(d, 1)) make(`${t.id}@${d}`, d, false);
      } else {
        // A task with a range counts as "today" for the whole range.
        make(t.id, from <= today ? today : from, to < today ? to : null);
      }
    }
    return out.concat(Crunch.endingSoon(state, today));
  },

  // Things for spare time: no due date, never late, a fresh checkbox every day.
  generalItems(state, today) {
    return state.general
      .filter((t) => !t.to || t.to >= today)
      .map((t) => ({ key: `${t.id}@${today}`, day: today, late: null, daily: true, title: t.title, note: t.note || "",
        done: !!state.done[`${t.id}@${today}`] }));
  },

  // Timeline items join the regular list for their last week, under the day they
  // end, sharing the timeline's checkmark. Left out: results to wait for, and "if"
  // items, which may never happen. After the end only set dates stay on, as late.
  timelineKey: (t) => `timeline:${t.id}`,
  endingSoon(state, today) {
    const out = [];
    for (const t of state.timeline || []) {
      const end = t.date || t.to;
      if (!end || t.wait || t.sure === "if" || end > Crunch.addDays(today, 7)) continue;
      const late = end < today;
      const key = Crunch.timelineKey(t);
      const doneOn = state.done[key];
      if ((late && t.sure !== "fixed") || (doneOn && doneOn < today)) continue;
      const ends = !t.date && !late && `Ends ${Crunch.parse(end).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
      out.push({ key, day: late ? today : end, late: late ? end : null, daily: false, title: `${t.track}: ${t.title}`,
        note: [ends, t.note].filter(Boolean).join(". "), done: !!doneOn });
    }
    return out;
  },

  countToday(state, today) {
    return Crunch.items(state, today).filter((i) => i.day === today && !i.done).length;
  },

  // Rows for the overlay, soonest first, daily tasks last within each day.
  // Ticked tasks stay (struck through) for the rest of the day they were ticked.
  upcoming(state, today) {
    return Crunch.items(state, today)
      .filter((i) => !i.done || state.done[i.key] === today)
      .sort((a, b) => !!b.late - !!a.late || a.day.localeCompare(b.day) || a.daily - b.daily);
  },

  // If only checkmarks changed since the last draw, update them in place and
  // return true. Rebuilding rows mid-click would make the browser drop the click.
  drawn: null,
  updateInPlace(container, items, today) {
    const shape = JSON.stringify([today, items.map((i) => ({ ...i, done: 0 }))]);
    if (shape !== Crunch.drawn) {
      Crunch.drawn = shape;
      return false;
    }
    const done = new Map(items.map((i) => [i.key, i.done]));
    for (const box of container.querySelectorAll("[data-key]")) {
      box.checked = done.get(box.dataset.key);
      box.closest(".row").classList.toggle("done", box.checked);
    }
    return true;
  },

  // Writes run one after another so quick ticks can't overwrite each other.
  writes: Promise.resolve(),
  setDone(key, checked) {
    const write = async () => {
      const { done } = await browser.storage.local.get({ done: {} });
      if (checked) done[key] = Crunch.iso();
      else delete done[key];
      await browser.storage.local.set({ done });
    };
    return (Crunch.writes = Crunch.writes.then(write, write));
  },

  dayLabel(row, today) {
    if (row.late) return "Late";
    if (row.day === today) return "Today";
    const near = row.day < Crunch.addDays(today, 7);
    return Crunch.parse(row.day).toLocaleDateString("en-US", near ? { weekday: "short" } : { month: "short", day: "numeric" });
  },
};
