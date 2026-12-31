# Crunch List

A Firefox extension with two parts:

- **A small reminder on every website** with the next few tasks. It can shrink to a circle.
- **A full page on every new tab** with the checklist grouped by date, next to a timeline that moves with the date.

Tasks come from a JSON file and are stored only in Firefox. Nothing is sent anywhere.

## The list file

See [`tasks.example.json`](tasks.example.json). `tasks` show in the reminder and the checklist. `timeline` shows only on the full page, except that in its last week an item also joins the regular list (not `if` or `wait` items).

**Tasks** need an `id`, a `title` and one of:

| Kind | Fields |
|---|---|
| One day | `date` |
| Any time in a window | `from`, `to` |
| Every day | `daily: true`, `from`, `to` |

`note` is optional. Dates are `YYYY-MM-DD`.

**General items** (`general`, optional) are for spare time. They need an `id` and a `title`, and can have a `note` and `to`, the last day to show them. They fold away under Today and their checkmarks reset every day.

**Timeline items** need an `id` and a `title`. Without dates they go under "No date yet". With `date` or `from`/`to` they also need:

- `track`: the row. Each row gets its own color.
- `sure`: `fixed` (date is set, solid), `approx` (rough date, faded) or `if` (only if an earlier step goes well, dashed).

Optional: `note`, `when` (text shown instead of the dates), `after` (ids it depends on), `wait: true` (a result to wait for, so never late).

Checkmarks are stored by `id`, so keep an item's id when editing it and don't reuse old ones.

## Install

- **To try it:** open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `extension/manifest.json`. It goes away when Firefox restarts.
- **To keep it:** change the extension `id` in `extension/manifest.json` to your own, run `./package.sh`, upload `crunch-list.zip` to [addons.mozilla.org](https://addons.mozilla.org/developers/addon/submit/upload-unlisted) as unlisted, and install the signed file.

Then click **Load a list** on the new tab page and pick your JSON file. For a temporary install, you can also save it as `extension/tasks.json` and it loads by itself.

## Code

Plain JavaScript in `extension/`, with no build step or dependencies.

| File | What it does |
|---|---|
| `lib.js` | Dates, checking list files, which tasks show when, saving checkmarks |
| `background.js` | Toolbar button and count, loading a bundled `tasks.json` |
| `overlay.js` | The reminder on websites |
| `list.html`, `list.css`, `list.js` | The full page and checklist |
| `timeline.js` | The timeline: drawing, zoom, details |
| `dom.js` | Small helpers for the full page |
