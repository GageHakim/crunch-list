// Small helpers for the list page and its timeline.
"use strict";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
};
const fmt = (iso, opts) => Crunch.parse(iso).toLocaleDateString("en-US", opts);
const shortDate = (iso) => fmt(iso, { month: "short", day: "numeric" });
const weekday = (iso) => fmt(iso, { weekday: "long" });
