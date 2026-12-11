# Ledger

Apply of #1906. Worktree `.claude/worktrees/1906-apply`, branch `1906-apply`.

## Decisions of the sublead

- The one UI test run was held by another agent. The gate runner ran the browser tests.

## Tasks

- [x] Task 1: the Menu component and its specimens (1.5 run by the gate runner: baselines written, forms match, axe passes, D3 test passes with the expectation `[role="option"]:focus, [role="menu"]:focus`)
- [x] Task 2: the browser tests of the menu and the README (2.1 probe: `page.keyboard.press('ContextMenu')` gives the `keydown` with the key `ContextMenu` and opens the menu; 2.3 run: 5 runs, 4 tests fail in each, see findings)

Task 1: implementer, review (T1-I1, M1-M3), fixer, re-review (0 findings). Not run: UI run: step 1.5 (baselines components-menu-light and components-menu-dark, axe, the D3 focus test).

Task 2: implementer, review (T2-I1..I3, M1..M3), fixer, re-review (T2-M4). Not run: UI run: 2.1 probe, the failing run of 2.2, all browser tests, 2.3 (5 runs). The gate runner must run them. Open: T2-I3 escalated.

Gate run (earlier run, history): the failing run with a break in `Menu.tsx` (no `openAt` in `onKeyDown`) fails the test "light: Escape closes the menu and the target has the focus"; the file is restored. Result lines of the 5 runs of the 22 menu tests: plain 1: 4 failed, 18 passed; plain 2: 5 failed, 17 passed (extra: "dark: a click on a disabled item keeps the menu open", toHaveCount); plain 3: 4 failed, 18 passed; under load 1: 4 failed, 18 passed; under load 2: 4 failed, 18 passed. The 4 failures of each run: "a right click opens the menu at the point" and "Shift+F10 opens the menu below the target" in light and in dark. Cause: the menu opens above the target. The frame of the scope (`overflow: hidden`, 643 px high) clips the popup, so Base UI flips it. Not corrected (specimen layout, not test code). Finding: the open specimens are not in the baselines `components-menu-light` and `components-menu-dark`: the popup is in the element of the scope, outside the element of the screenshot, and `isolate` hides it. Test fixes: the wheel event before a focus (the page resets the scroll at the first focus before a person gives input), a fresh target box in each poll, a margin of 2 px in the guards of the bottom-edge test, and the menu-key test uses `page.keyboard.press('ContextMenu')`.

State at the fix commit: e62cb5095 put the open specimens in the baselines and made the tests wait for the position. The flip of the menu had a second cause: the race of `center()` (the focusin reset of `main.tsx` ran before the wheel event). The final fix wave removes it with a `wheel` event on the document and a hold point on `scrollY`. Failing run of `center()` with no wheel dispatch: the Shift+F10 test fails at the hold point (`Expected: 429`, `Received: 0` for `scrollY`, style-guide.spec.ts:2027); the line is restored. The 5 result lines of the 22 menu tests at this state: plain 1: 22 passed (10.8s); plain 2: 22 passed (9.3s); plain 3: 22 passed (9.6s); under load 1: 22 passed (9.6s); under load 2: 22 passed (9.5s).

Gate 3 (origin/main merged, HEAD at the run in `.superpowers/guide-run.txt`): test guide step 1 pass (45 tests); step 2 the server starts and the page answers 200, the interactions run as the program of step 3 (no person at a browser); step 3 pass (67 passed, `--project=style-guide --grep "menu|forms|select"`, run with `WISHEM_UI_GATE=1` because heavy.mjs refuses a UI run with no `--`).

Fix wave 3 (rulings R1-R3 of final review 2): each menu test that focuses the target has a hold point on `scrollY` before the open (fix wave 3b added it to the menu key test, to "Escape after a right click", and to the right click test; checked: the four specimens, page scrolls, right click, Shift+F10, menu key, Escape, disabled item, click outside, scope surface, bottom edge, 390 pixels narrow, 390 pixels Shift+F10; the wheel of the bottom-edge test is a `wheel` event on the document). Two new tests per theme cover guide items 2.3 and 2.6. Failing runs: no focus return on Escape fails "Escape after a right click closes the menu and the target has the focus" at `toBeFocused` (Expected: focused, Received: inactive); a `min-width` of 500 px on the popup fails "at 390 pixels Shift+F10 on the try-it target opens a menu in the viewport" at the box poll (Expected: true, Received: false). The 5 result lines of `--project=style-guide --grep menu` before wave 3b (43 tests match; logs in `.superpowers/menu-run-1..5.log`): plain 1: 43 passed (22.0s); plain 2: 43 passed (22.5s); plain 3: 43 passed (22.6s); under load 1: 43 passed (23.1s); under load 2: 43 passed (23.7s).

Wave 3b runs (`--grep menu`, 43 tests): plain 43 passed (22.5s), 43 passed (24.1s), 43 passed (24.1s), 43 passed (23.9s); under load 43 passed (25.4s), 43 passed (23.5s). Break: a stale scroll value from `center` fails the right click test at the hold point (Expected: 429, Received: 466) and the menu key test and the right click Escape test at their hold points.
