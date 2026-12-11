# Tasks

Each implementer follows "Tests and fixtures" of the design. Write each test first and show its failing run before the code. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Run `test:ui` only for one spec file, with `--grep`, or with `--project=<name>`: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- <spec file or option>`. For a browser test: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, and no process stays after a pass or a failure. Run each new or changed browser test 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <test command for the one file>`), and report each result line. Use no port from 4771 to 4773 and no port of `docs/flow/ports.md`. Report each finding outside the task and do not correct it.

## Task 1: The menu keeps its keys

Read: design.md "Context", D1, "Interfaces", "UI", "Tests and fixtures", "Risks / Trade-offs"; spec `wishem/design-system/component-catalog` ("The menu keeps its keys", "The menu with a keyboard and a screen reader", "The menu returns the focus before it reports a choice")

Files: `ui`: `src/components/Menu.tsx`, `src/components/Menu.test.tsx`, `README.md` (`## Menu`); `.changeset/1985-01-menu-keeps-keys.md`, `.changeset/1985-03-dependents.md`
Interfaces: produces the `onKeyDown` handler of `BaseMenu.Popup` (D1). Task 2 adds its type-ahead in the capture handler, before this handler.

- [ ] 1.1 Write the Task 1 cases of "Tests and fixtures" in `Menu.test.tsx` first, show the failing run of the Enter case and the Delete case (the other Task 1 cases pass on `main`), then add the handler of D1 to `Menu.tsx`. Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-ui exec vitest run src/components/Menu.test.tsx` (each test passes, the existing Escape tests too).
- [ ] 1.2 Add one paragraph to `## Menu` of `nodejs/wishem/ui/README.md`: a key in the open menu does not reach a key handler of an ancestor of `<Menu>`; Escape closes the menu and the focus goes back to the target. Add to the TSDoc of `Menu` in `Menu.tsx`: "A key in the open menu does not reach an ancestor of the menu, except Tab."
- [ ] 1.3 Add the changeset `1985-01-menu-keeps-keys.md` (patch of `@thrashplay/wishem-ui`: "A key in the open menu does not reach the key handlers of the ancestors of the menu") and `1985-03-dependents.md` (patch of each dependent of "Package Impact"). Run typecheck and lint of `@thrashplay/wishem-ui` with `heavy.mjs`.

## Task 2: Type-ahead skips a disabled item

Read: design.md "Context", D2, "UI", "Tests and fixtures", "The test guide", "Risks / Trade-offs"; spec `wishem/design-system/component-catalog` ("The menu with a keyboard and a screen reader", "The menu keeps its keys", "The style guide shows the menu")

Files: `ui`: `src/components/Menu.tsx`, `src/components/Menu.test.tsx`, `README.md` (`## Menu`); `workbench-app`: `tests/style-guide.spec.ts` (group `menu`); `.changeset/1985-02-typeahead-skips-disabled.md`
Interfaces: consumes the popup handlers of Task 1.

- [ ] 2.1 Write the Task 2 cases of "Tests and fixtures" in `Menu.test.tsx` first, show the failing run (the `d` case fails on `main`), then add the type-ahead of D2 to the capture handler in `Menu.tsx`. Verify with `heavy.mjs pnpm --filter @thrashplay/wishem-ui exec vitest run src/components/Menu.test.tsx`.
- [ ] 2.2 Add the browser test of "Tests and fixtures" to the group `menu` of `style-guide.spec.ts`. Run it with `--grep` 5 times as the head of this file says, and report each result line. No baseline changes.
- [ ] 2.3 Add one sentence to `## Menu` of `README.md`: type-ahead, the arrow keys, Home, and End skip a disabled item. Add the changeset `1985-02-typeahead-skips-disabled.md` (patch of `@thrashplay/wishem-ui`: "Type-ahead in the menu skips a disabled item"). Run typecheck and lint of `@thrashplay/wishem-ui` and `@thrashplay/wishem-workbench-app` with `heavy.mjs`. Change the TSDoc of `MenuItem.disabled` in `Menu.tsx` to: "Dims the item. A person cannot choose it, and the arrow keys and type-ahead skip it."

## Workflow follow-up

- Do the test guide of design.md.
- Archive the change after the final review.
