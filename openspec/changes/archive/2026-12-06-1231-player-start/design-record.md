# Design record

Text that no implementer needs. See design.md for the plan.

## The proof of the cause

`/workspace/.agent/wishem/reports/handson/play-paused.log` (`wishem: the time of the product starts paused`) and the screenshots `32-bb-late-open.png` (`Lives: 0`, `GAME OVER`) and `33-bb-paused-open.png` (the first picture that never moves).

## The cause on main

- `product-build/src/run/product-process.ts` calls `startProductConstruct` with `running: !paused`. The clock (`startProductClock`) sends ticks from the start of `construct.mjs`, also with no page open.
- `product-build/src/page/ProductPage.tsx` draws the part `store` and the state of the link. It reads no part `time` and sends no input of the time. With `--paused`, nothing on the page can send `time/set-running`.
- D1 reason: the Godot application has no start control, and a build with no page has no control at all, so those runs start as on `main`.
- The plan review (opus, probes in `/workspace/.agent/wishem/reports/1231/plan-review/`) proved the cause with real runs, and found that `page.ui.test.ts`, `images.page.ui.test.ts`, `release-assets.guide.test.ts`, `build-product.packages.test.ts`, and the other `main*.test.ts` files need no change.

## The second example of `--paused` and the state of the time

```text
$ node run.mjs --paused
wishem: product brick-breaker
wishem: 4 component types, 43 entities
wishem: the time of the product starts paused
wishem: the game waits for Start on the page
wishem: page at http://127.0.0.1:4770/
wishem: link at ws://127.0.0.1:4770/link
```

```mermaid
stateDiagram-v2
  [*] --> Waiting: run.mjs starts (running false, ticks 0)
  Waiting --> Running: Start (page)
  Running --> Paused: last page link closes (product-process)
  Running --> Faulted: a handler throws (update)
  Paused --> Running: Resume (page)
  Running --> [*]: run.mjs stops
```

`node run.mjs --port x` ends with exit code 2 and the usage line (unchanged).

## Open work in the same files and open Bug issues

- #955 (`955-asset-list-field`, final review): changes `construct-manager/README.md`, `construct-manager/src/product-changes.ts`, `docs/architecture/README.md`, and `render.mjs`. No overlap with `product-construct.ts`. The second change to merge rebases the README texts and runs `render.mjs --check`.
- #971 (`971-agent-package-tools`, apply): plans changes to `docs/designer-guide.md`, `docs/flow/ports.md`, `docs/architecture/render.mjs`, and `nodejs/wishem/CLAUDE.md`. This change adds no port and no package. The designer guide sections differ ("Packages" against "Run a build"); the second to merge rebases.
- #1245 (`1229-stage-input-message`): merged (eb831d64); the apply starts from main after it. It changed `docs/designer-guide.md` (a new section about a click in the stage) and the stage paragraph of `docs/architecture/README.md`. No code overlap. The designer guide text of this change says that a click in the page of a build reaches the views with the full input port, which stays true after #1245.

Open Bug issues that touch the same files or behavior:

- #1174 (the start-limit test of `run.mjs` flakes on CI): the same test file family (`main.usage.test.ts`). This change does not touch that test and does not fix it.
- #1085 (a pause that waits behind a rewind): the same input `time/set-running` `false`. A product build has no rewind source, so D3 cannot meet it. No change.
- #1200 (break-test of `product-build`, a Review, not a Bug) will cover the new code.

## Rejected alternatives

- remove `--paused` (it is the only paused start with `--godot` and with no page, and tests and `run-in-godot-image.ts` use it).
- a start on the first page link with no control (a player who opens the page late still loses the first seconds, and a reload would start the game with no action).
- a `pagehide` message from the page (a crash or a lost link sends nothing).
- a new event of the hub (it changes the contract of the hub for one consumer).
- a bar above the game (a player can miss it, and a click on the game acts while the time is paused).
- start on any key or click (no visible control, and a click on the game would also act).
