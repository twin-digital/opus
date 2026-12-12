# Tasks

Write each test first and show the failing run. A task with a browser follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Report each finding outside the task and do not correct it.

## Task 1: The scope module and the scope of the workbench CSS

Read: design.md D1, D2, D3, D4, D7, "Interfaces", "Examples", "Rules of the tests", "Step 1: the text path"; spec `wishem/workbench/stage` "The styles of a view apply only to the picture", "The global at-rules of a view stay global"

Files: `workbench-app`: `src/components/stage-scope.ts` (new: the constants, `GLOBAL_AT_RULES`, `isGlobalAtRule`, `scopeCssText`), `src/components/stage-scope.test.ts` (new), `vite.config.d/55-stage-scope.js` (new), `src/components/StageFrame.tsx` (the attribute `data-stage-picture` on the picture), `src/components/StageFrame.test.tsx`, `src/components/ViewError.tsx` (an outer `div` with `data-stage-workbench` and no class, an inner `div` with the classes), `src/components/ViewError.test.tsx`, `src/style-guide/sections/components/RunControls.tsx` (inline styles in the picture), `README.md` (a line for the plugin `wishem-stage-scope` and the attributes `data-stage-picture` and `data-stage-workbench`, next to `projectStylesPlugin`); `.changeset/1660-01-workbench-scope.md`
Interfaces: produces `PICTURE_ATTRIBUTE`, `WORKBENCH_ATTRIBUTE`, `WORKBENCH_SCOPE`, `VIEW_SCOPE`, `GLOBAL_AT_RULES`, `isGlobalAtRule`, `scopeCssText` (Tasks 2 and 3 consume them).

- [x] 1.1 The browser probe, before each other step of this task. Only the agent that has the one UI test run does this step; if your brief does not name you, stop and ask the lead agent. Write a page in `.superpowers/` with `<style>@scope (:root, [data-i]) to ([data-p] > *) { :root { padding-top: 1px } :root:scope { padding-right: 1px } html:scope { padding-bottom: 1px } .x { padding-left: 1px } }</style>` and a body with `<div data-p><div data-i class="x"><div class="x"></div></div></div>`. Open it in the Chromium of Playwright and read the computed `padding-top`, `padding-right`, `padding-bottom`, and `padding-left` (not inherited) of `html`, of the island root, and of the inner `div`. The result that D1 needs: `padding-top` is 1px on no element; `padding-right` and `padding-bottom` are 1px only on `html`; `padding-left` is 1px on the inner `div` and not on the island root. Put the result in the report. If the result is different, stop and report it.
- [x] 1.2 Write `stage-scope.test.ts` first: the input and the output of "Examples"; the `@layer` block case; each global at-rule of the spec stays in place; `@layer a, b;` stays; braces and `}` in a string, in a comment, and after a `\` escape do not end a block; a run of only comments gets no block; the output of a second call is the same as the first (idempotent); an empty input gives an empty output; with `rootRewrite`, the selectors `:root` and `html` of a list become `:root:scope` and `html:scope`, and `:root.x`, `body`, and `.html` do not change; with no `rootRewrite`, no selector changes; `WORKBENCH_SCOPE` holds the island root `[data-stage-workbench]` and the limit `[data-stage-picture] > *`. Show the failing run, then write the module.
- [x] 1.3 Write the tests first: the picture element of `StageFrame` has `data-stage-picture`; the outer `div` of `ViewError` has `data-stage-workbench`, its `role` and `aria-label`, and no class; and an inner `div` has the classes `mx-4 my-2`. Then change the components.
- [x] 1.4 Add the plugin `wishem-stage-scope` (D4). Run `vite build --mode style-guide` with `heavy.mjs` and check the CSS in `dist-style-guide`: each style rule is in the workbench scope, and `@font-face`, `@keyframes`, and `@property` are outside. If the minifier drops or changes `@scope`, stop and report it.
- [x] 1.5 Change the picture content of the specimens of the run controls to inline styles (D7). The inline style of the `p` element also holds `margin: 0`. Verify that `git diff` changes no screenshot baseline file; the UI agent runs the style guide project in Task 4.
- [x] 1.6 Add a line to `README.md` next to `projectStylesPlugin`: the plugin `wishem-stage-scope` puts the workbench CSS in the workbench scope, the picture element has `data-stage-picture`, and a workbench island in the picture has `data-stage-workbench`.
- [x] 1.7 Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 2: The style elements of a view

Read: design.md D1, D2, D5, "Interfaces", "Rules of the tests"; spec `wishem/workbench/stage` "The styles of a view apply only to the picture", "The global at-rules of a view stay global", "The stage names the styles that are not scoped"

Files: `workbench-app`: `src/components/stage-scope.ts` (`RuleList`, `scopeSheet`, `scopeViewStyles`), `src/components/stage-scope.test.ts`, `src/components/StageFrame.tsx` (call `scopeViewStyles` in the layout effect), `src/components/StageFrame.test.tsx`; `.changeset/1660-02-view-styles.md`
Interfaces: consumes `VIEW_SCOPE`, `isGlobalAtRule` (Task 1); produces `scopeSheet`, `scopeViewStyles`.

- [x] 2.1 Write tests of `scopeSheet` first with a fake `RuleList`: a style rule gets `@scope ([data-stage-picture] > *) { … }` at its index; a global at-rule stays; an `@layer` block gets the walk inside; the order of the rules stays; a throwing `insertRule` removes that rule and gives one `console.warn` line; a rule that already has the scope stays the same. Show the failing run, then write `scopeSheet`.
- [x] 2.2 Write tests of `scopeViewStyles` first, with a spy on the sheet of each `style` element (jsdom): a `style` element present at the start, an added `style` element, an added subtree that holds a `style` element, a changed text (`characterData`, a new sheet object), a new text of the `style` element (`style.textContent = '…'`, a `childList` record on the `style` element), a sheet that is done is not walked again (`WeakSet`), and a second call of `scopeViewStyles` on the same picture walks no sheet again. The stop function disconnects the observer. Show the failing run, then write `scopeViewStyles` and call it in `StageFrame`.
- [x] 2.3 Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 3: The CSS files of the product views

Read: design.md D1, D3, D6, "Interfaces"; spec `wishem/workbench/stage` "The styles of a view apply only to the picture"

Files: `workbench-app`: `scripts/start.ts` (`viewScopePlugin` in the plugin list), `src/start.view-scope.test.ts` (new), `README.md` (a line for the plugin `wishem-view-scope`); `.changeset/1660-03-view-css-files.md`
Interfaces: consumes `scopeCssText`, `VIEW_SCOPE` (Task 1); produces `viewScopePlugin`.

- [x] 3.1 Write `start.view-scope.test.ts` first: the transform of the plugin scopes a `.css` module of the product views folder (by the path and by the real path through a symbolic link), and returns `undefined` for a `.css` module outside the folder, for the project views folder, for a `.tsx` module, and for no folder. Show the failing run, then write the plugin and add it to the server of `start.ts`. Add a line to `README.md` next to `projectStylesPlugin`: the plugin `wishem-view-scope` puts each CSS file of the product views folder in the view scope.
- [x] 3.2 Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 4: The browser tests and the test guide

Read: design.md D1, D5, D6, D7, "Rules of the tests", "Step 2: the views of the issue in the browser", "Step 3: the same steps as a program", "Risks / Trade-offs"; spec `wishem/workbench/stage`

Files: `workbench-app`: `tests/stage-styles.guide.spec.ts` (new), `tests/__screenshots__/` (the new baseline, and each baseline that shows a product view and changes), `playwright.config.ts` (`testMatch` of `stage-fit`); `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`; `.changeset/1660-04-stage-styles-tests.md`
Interfaces: consumes Tasks 1, 2, and 3.

- [x] 4.1 Write `stage-styles.guide.spec.ts` with each scenario of the requirement "The styles of a view apply only to the picture" and of "The global at-rules of a view stay global": the computed style of a workbench button, of the page scroll, of an element with `text-fg`, and of the elements of the view; the font through `document.fonts.check`; the images through `naturalWidth` and the computed `background-image`; the animation through `getAnimations()`; the error state of a view (a view that throws) keeps its look: the computed border color of the danger `Callout` on the stage equals the border color of the danger `Callout` in the style guide. Add the screenshot of "Rules of the tests". Show a failing run with the scope of Task 2 turned off.
- [x] 4.2 Run `test:ui` of `workbench-app` for the projects `stage-fit`, `input-map`, `stage-send`, `bytes`, `stage-restart`, `run`, `product`, `workbench`, `style-guide`, `project-views`, and `project-views-files`. For each changed baseline, look at the image, update it, and give the reason in the report. Run `stage-fit` 5 times (3 plain, 2 with `under-load.mjs`) and give the result lines.
- [x] 4.3 Add the section "The styles of a view" to the guide of the milestone. In "The limits of the closed area", replace the line about the global CSS of a view with the limits of "The stage names the styles that are not scoped". Change the count of step 6. Do each step on the branch and write the real result after each step.
- [x] 4.4 Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run lint and test of `@thrashplay/wishem-workbench-app` and test of `@thrashplay/wishem-docs-check` with `heavy.mjs`.

## Workflow follow-up

- The final review runs build, typecheck, and test with the filter `...@thrashplay/wishem-workbench-app`, `test:ui` of `workbench-app` (the projects `stage-fit`, `input-map`, `stage-send`, `bytes`, `stage-restart`, `run`, `product`, `workbench`, `style-guide`, `project-views`, and `project-views-files`), and the steps of the test guide.
- Archive the change, then finish the branch with `superpowers:finishing-a-development-branch`.
