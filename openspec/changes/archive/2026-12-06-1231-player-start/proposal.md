---
issue: https://github.com/twin-digital/opus/issues/1231
milestone: https://github.com/twin-digital/opus/milestone/34
---

# Proposal

## Why

A built game starts its clock when `node run.mjs` starts. A player who opens the page 25 seconds later sees `Lives: 0 Score: 40 GAME OVER`. The page has no start control. With `--paused`, nothing on the page can start the time, so the game never moves. The designer guide does not tell how a built game starts and does not name `--paused`. The hands-on session of 2026-12-05 found this (finding 3, screenshots `32-bb-late-open.png` and `33-bb-paused-open.png`).

## What Changes

- A build with a page that runs with no `--godot` waits for the player. The time starts paused. The terminal shows `wishem: the game waits for Start on the page`.
- The page shows a cover over the game with one button. The button is `Start` before the first tick and `Resume` after it. A click, Enter, or Space sends `time/set-running` with `running` `true` through the input port of the page. The button has the focus when the cover shows.
- When the last page closes or loses its link, the construct process pauses the time. A reload of the only page and a page that opens later show `Resume`. Two pages show one game. Start in one page starts the game in each page.
- While a fault of a script holds the construct, the page shows a status text and no button.
- `--paused` stays. It starts the time paused in each build, also with `--godot` and with no page. A build with no page, and a run with `--godot`, start the time at once when `--paused` is not given, as before.
- `run.mjs` passes `--godot` to `construct.mjs` when the Godot application draws the run.
- `startProductConstruct` of `construct-manager` gives the IDs of the subsystems of the link clients to a new option.
- The designer guide "Run a build", `README.txt` of a build, the README of `product-build`, and the architecture document tell how a built game starts, what each option of `run.mjs` does, and what happens at a reload, with two pages, at a close, at a game over, and in a game with no end.
- No **BREAKING** change to a published package. The default start of a build with a page changes for the end user.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/distribution/product-process`: the time of a build with a page waits for the player; the start line; `--paused` in each mode; the pause when the last page closes; the `--godot` flag of the construct process.
- `wishem/distribution/product-page`: the start control (`Start` and `Resume`), its keyboard, focus, and ARIA behavior, the status of a fault, and the behavior at a reload and with two pages.

## Impact

- `nodejs/wishem/construct-manager`: `src/product-construct.ts` (option `onLinkSubsystems`), tests, README.
- `nodejs/wishem/product-build`: `src/run/` (`main.ts`, `construct.ts`, `product-process.ts`, a new `src/link-ids.ts`, `run-build.ts`), `src/page/` (`ProductPage.tsx`, `index.html`), `src/build/readme.txt`, tests in `src/` and `tests/`, README.
- `nodejs/wishem/workbench-archive`: guide tests that run a build with a page and need ticks start the time through the link.
- `nodejs/wishem/docs/designer-guide.md`, `nodejs/wishem/docs/architecture/README.md` (text only: no new container, package, or dependency between packages).
- The product page does not use the design system of the workbench, so the style guide does not change.
- Out of scope: packaging, installers, and the distribution of a player build (milestone on hold); a `New game` control; a start control in the Godot application.
