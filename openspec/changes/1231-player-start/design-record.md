# Design record

Text that no implementer needs. See design.md for the plan.

## The proof of the cause

`/workspace/.agent/wishem/reports/handson/play-paused.log` (`wishem: the time of the product starts paused`) and the screenshots `32-bb-late-open.png` (`Lives: 0`, `GAME OVER`) and `33-bb-paused-open.png` (the first picture that never moves).

## Open work in the same files and open Bug issues

- #955 (`955-asset-list-field`, final review): changes `construct-manager/README.md`, `construct-manager/src/product-changes.ts`, `docs/architecture/README.md`, and `render.mjs`. No overlap with `product-construct.ts`. The second change to merge rebases the README texts and runs `render.mjs --check`.
- #971 (`971-agent-package-tools`, apply): plans changes to `docs/designer-guide.md`, `docs/flow/ports.md`, `docs/architecture/render.mjs`, and `nodejs/wishem/CLAUDE.md`. This change adds no port and no package. The designer guide sections differ ("Packages" against "Run a build"); the second to merge rebases.
- #1245 (`1229-stage-input-message`, open pull request): changes `docs/designer-guide.md` (a new section about a click in the stage) and the stage paragraph of `docs/architecture/README.md`. No code overlap. The designer guide text of this change says that a click in the page of a build reaches the views with the full input port, which stays true after #1245.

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
