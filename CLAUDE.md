# Crunch List

Personal Firefox extension: a small list of the next few tasks on every website that opens a checklist grouped by date.
The user comes back here with a brainstormed task list; the usual job is to rewrite `extension/tasks.json`.

The full list page (`list.html`) is also the new tab page and homepage. The user chose this over a blank new tab with the overlay.

## Updating the list
- Get today's date first and turn "tomorrow", "Friday" etc. into real dates.
- One-time task: `id`, `title`, optional `note`, and `date` (YYYY-MM-DD). It stays, marked late, until checked.
- One-time task with a window: `from` and `to` instead of `date`. Shows from `from`, late after `to`.
- Daily task: `"daily": true` with `from` and `to`. Checked off separately each day; missed days don't carry over.
- Checkmarks are stored in Firefox by `id`. Keep the id of a task that is continuing; never reuse an old id for a new task.
- Timeline items go in the `timeline` list of the same file, not `tasks`: they show only on the full page, not the overlay, until their last week.
  Each has `id`, `track` (the row), `title`, `sure` (`fixed`, `approx`, `if`) and `date` or `from`/`to`. Optional: `when` (shown instead of
  the dates), `note`, `after` (ids it depends on), `wait: true` (a result to wait for, never late). No `track` or dates = "No date yet".
- In its last week a timeline item also shows in the checklist and overlay by itself (`endingSoon` in `lib.js`), except `if` and `wait` items.
  So don't copy timeline items into `tasks`. When an `if` item becomes real, change its `sure` or it won't show up there.
- Spare-time things go in the `general` list: `id`, `title`, optional `note` and `to` (last day to show it). They sit in a foldable part
  under Today, never in the overlay, never late, and their checkmarks reset daily. Keep titles short ("Study for econ").
- Loading a file without `timeline` or `general` keeps the stored one.
- Drop finished or outdated tasks unless the user wants them kept.

## Getting it into Firefox
- Signed install: the user clicks "Load a list" on the checklist page and picks `extension/tasks.json`. No reinstall.
- Temporary install (about:debugging): click Reload there; a changed `tasks.json` is picked up automatically.

## Code changes
- Bump `version` in the manifest, then run `./package.sh`. It leaves `tasks.json` out so personal tasks never go to Mozilla.
