# Design record

Text that an implementer does not need. `design.md` holds the decisions and the contracts.

## Rejected alternatives

- D1: a constant in `core` or in `ui`. Only the workbench panel uses the limit, and a test ties the guide text to it (D7).
- D3: a `role="status"` count text. Each push of a generator would announce it.
- D3: the button below the items. It moves when the list opens, so the focus jumps with the page.

## Facts of `main` (1dc95f4d) that the design relies on

- `EntityInspector` is keyed by the entity ID in `ProductPanel`, so a different entity mounts new rows.
- `Button` of `@thrashplay/wishem-ui` passes each native attribute (`aria-expanded`, `aria-controls`) to its `<button>`, and has the variant `quiet`.
- The style guide has eleven groups in `tests/style-guide.spec.ts` (`groups`) and `src/style-guide/sections/Components.tsx`. The narrow specimens of the field rows are in `Narrow.tsx` (group `panels`).
- `workbench-app` depends on `@thrashplay/wishem-agent`, which exports `readGuideTopic`.

## Examples

The row `images` of the entity `snap` after a push of 20 items, then the designer presses Tab to the button and Enter:

| Moment      | Count text       | Button (accessible name)                         | Items shown |
| ----------- | ---------------- | ------------------------------------------------ | ----------- |
| After push  | `8 of 20 shown`  | `Show all 20` (`Show all 20 images`), expanded F | 13 to 20    |
| After Enter | `20 of 20 shown` | `Show the last 8` (`Show the last 8 images`), T  | 1 to 20     |
| One more    | `21 of 21 shown` | `Show the last 8`, T                             | 1 to 21     |
| Rewind to 2 | (none)           | (none); focus on `Clear images`                  | 1 to 2      |

## Open work in the same files

- #951 (`951-task-status`, apply): `agent/guide/view-api.md` (the task members), `tests/style-guide.spec.ts` and `Components.tsx` (a group `tasks`), `playwright.config.ts`, `workbench-app/README.md`, `docs/designer-guide.md`, and ADDED deltas of `wishem/agent/guide` and `wishem/design-system/component-catalog`. Text merges. The change that merges second rebases, keeps both groups, and takes the screenshots of its own group again.
- #1271 (`1271-image-list-files`, plan): `docs/designer-guide.md` and `src/start.image-list.guide.test.ts`. This change does not edit that test. Text merges.
- #1272 (`1272-task-secrets`): `workbench-app/README.md` (Task 3) and `docs/designer-guide.md`, section "Secrets" (Task 5). Text merges.
- CI Stability: #1322 (`playwright.config.ts`, `workbench-app/README.md`), #1330 (`tests/style-guide.spec.ts`), #1327 (`EntityInspector.tsx`, which this change does not edit).

## Open bugs that touch the same files or behavior

- #1301 (the browser tests of one server fail together; the job `ui-tests` has a limit of 20 minutes): the two new tests add about 1 minute to the servers `image-list` and `asset-list`. Each test rewinds in a `finally`, so a failure leaves the fixture state for the other test of the server.
- #1063 and #1039 (servers left on a port after a cut or a timeout) and #1222 (the Vite cache): they apply to the servers on 4202 and 4205. The implementer stops a server that stays on a port by its process group and reports it.
- #1297 and #1213 (the write and the delete of asset files): steps 5 and 7 add 20 assets with bytes and remove them by a rewind.

## Open bugs with no action in this change

- #1058 (a list value with `toJSON` or a Proxy ends the process): the write of a list. This change reads lists in the page only. No change.
- #1334 (a poll during a reload): the new tests use `expect` with a locator, not a poll of `page.evaluate`.

## Risks / Trade-offs

- [The hidden items are out of view, so a designer can miss a dropped image of an old batch] → The count text says how many items hide, and one activation shows them.
- [The assets section still grows with each candidate] → Out of the scope of #1354; #1355 covers it with the helper of this change.
- [A list of 9 items hides one item] → The rule is the same for each length; the boundary is in the style guide and the tests.
