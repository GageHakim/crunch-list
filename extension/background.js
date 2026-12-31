"use strict";

// Load tasks.json whenever its text has changed. The copy made for signing has
// no tasks.json; there the list comes from the page's "Load a list" button.
async function syncBundledList() {
  let text;
  try {
    text = await (await fetch(browser.runtime.getURL("tasks.json"))).text();
  } catch {
    return;
  }
  const { bundled } = await browser.storage.local.get("bundled");
  if (text === bundled) return;
  await browser.storage.local.set({ ...Crunch.fromFile(JSON.parse(text)), bundled: text });
}

async function updateBadge() {
  const state = await browser.storage.local.get(Crunch.DEFAULTS);
  const n = Crunch.countToday(state, Crunch.iso());
  browser.browserAction.setBadgeBackgroundColor({ color: "#1d1a12" });
  browser.browserAction.setBadgeTextColor({ color: "#ffffff" });
  browser.browserAction.setBadgeText({ text: n ? String(n) : "" });
}

async function openList() {
  for (const view of browser.extension.getViews({ type: "tab" })) {
    const tab = await view.browser.tabs.getCurrent();
    if (!tab) continue;
    await browser.tabs.update(tab.id, { active: true });
    await browser.windows.update(tab.windowId, { focused: true });
    return;
  }
  await browser.tabs.create({ url: browser.runtime.getURL("list.html") });
}

browser.browserAction.onClicked.addListener(openList);
browser.runtime.onMessage.addListener((m, sender) => {
  if (m === "open-list") return openList();
  if (m === "get-zoom") return browser.tabs.getZoom(sender.tab.id);
});
browser.tabs.onZoomChange.addListener(({ tabId, newZoomFactor }) => {
  browser.tabs.sendMessage(tabId, { zoom: newZoomFactor }).catch(() => {}); // tab without an overlay
});
browser.storage.onChanged.addListener(updateBadge);
browser.alarms.onAlarm.addListener(updateBadge);
browser.alarms.create("badge", { periodInMinutes: 5 });
syncBundledList().catch(console.error).then(updateBadge);
