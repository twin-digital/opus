# Design

## Context

See proposal.md "Why". The page of the workbench is one document. `StageFrame` (`workbench-app/src/components/StageFrame.tsx`) draws the picture element. The views of the product (`renderer-react`) draw into that element. The workbench CSS is `@thrashplay/wishem-ui/theme.css`: Tailwind v4 output with `@layer theme, base, components, utilities`, `@property` rules, `@keyframes`, and `@font-face`. The `@tailwindcss/vite` plugins run with `enforce: 'pre'`, so a later Vite plugin sees the generated CSS. `scripts/start.ts` loads `vite.config.ts` (with `vite.config.d/*`) and adds its own plugins. A view folder can hold a CSS file: `viewFileProblem` refuses only code files. The decision of the lead flow is in the issue comment: one document, `@scope` in both directions, one `MutationObserver`, the global at-rules stay outside.

## Goals / Non-Goals

**Goals:** the requirements of the delta spec. The picture element keeps its workbench classes. No new dependency.

**Non-Goals:** a `link` sheet, an `@import`ed sheet, a `style` element that React hoists to `head`, a portal (the spec names them as limits). A script of a view that changes the workbench document. An iframe (#764).

## Decisions

### D1: The two scopes

- The workbench scope is `@scope (:root) to ([data-stage-picture] > *)`. The limit is each child of the picture, so the picture element keeps its classes and the content of the views is out of scope.
- The view scope is `@scope ([data-stage-picture] > *)`. Each child of the picture is a scope root. A scope root is in its own scope, so `div { … }` of a view matches the top element of a view, but not the picture element. `body`, `html`, and `:root` of a view match nothing.
- The scope adds no specificity, and each rule of one side has the same scope root, so the order of the rules in each side does not change.

### D2: One module for both paths

`src/components/stage-scope.ts` holds the selectors, the list of the global at-rules of the spec, `isGlobalAtRule`, `scopeCssText`, and `scopeSheet`. The Vite plugins (Node.js) and `StageFrame` (page) import it. It imports nothing from the DOM types at run time, so Node.js can load it.

### D3: The text path (Vite)

`scopeCssText(css, scope)` splits the CSS at the top level. The splitter knows comments, strings, escapes, and the depth of `{}`. It keeps each global at-rule in its place. It puts each run of other top-level items (style rules, `@media`, `@supports`, `@container`, `@scope`, `@starting-style`, other at-rules) in one block `<scope> { … }`. It recurses into the body of an `@layer` block. A run of whitespace and comments only gets no block. The output keeps the order of the items. The function is idempotent: an input that holds only blocks of the same scope returns unchanged.

### D4: The workbench plugin

`vite.config.d/55-stage-scope.js` adds a plugin `wishem-stage-scope` (no `enforce`). Its `transform` changes a module whose path (with no query, real path) is the real path of `@thrashplay/wishem-ui/theme.css`. It applies to `vite build`, to the style guide build, and to the server of `start.ts`. The project styles plugin of `start.ts` (`load`) adds `@source` lines before Tailwind, so the theme with the project views also gets the scope.

### D5: The page path (CSSOM)

`StageFrame` gives the attribute `data-stage-picture` to the picture element. In its layout effect it calls `scopeViewStyles(picture)` and calls the returned stop function in the cleanup. `scopeViewStyles`:

- Scopes each `style` element in the picture at the start.
- Makes one `MutationObserver` on the picture with `childList`, `characterData`, and `subtree`. For each record it scopes each `style` element in the added nodes, and the `style` element that holds a changed text node.
- `scopeSheet(sheet, scope)` walks `sheet.cssRules` from the end. A global at-rule stays. A rule with `cssRules` that is an `@layer` block gets the same walk. Each other rule is replaced at its index: `deleteRule(i)`, then `insertRule(`${scope} { ${rule.cssText} }`, i)`. A failed `insertRule` keeps the rule out and logs one `console.warn` line.
- A `WeakSet<CSSStyleSheet>` holds the sheets that are done. A change of the text of a `style` element gives a new sheet object, so the new sheet gets the scope again.
- The CSSOM change does not change the DOM, so React keeps its text nodes, and the observer of `fit` sees no record.

A `MutationObserver` callback runs as a microtask, before the next paint, so the unscoped rules never paint.

### D6: The CSS files of the views

`start.ts` adds a plugin `wishem-view-scope` with the product views folder (real path and path). Its `transform` applies `scopeCssText` with the view scope to each `.css` module in that folder. The project views folder does not get it: a project view styles the workbench.

### D7: The style guide specimens

The specimens of the run controls put elements with workbench classes in the picture (`bg-accent`, `text-fg`). These elements stand for a product view, so they use inline styles with the same look (`var(--accent)`, `var(--fg)`). The baselines of these specimens stay the same.

## The flow

```mermaid
sequenceDiagram
  participant V as Vite (start.ts)
  participant P as Page
  participant S as StageFrame observer
  V->>P: theme.css with the workbench scope
  V->>P: a view CSS file with the view scope
  P->>S: React draws a style element of a view
  S->>S: microtask: scopeSheet (view scope)
  S-->>P: the next paint shows only scoped rules
```

## Interfaces

`@thrashplay/wishem-workbench-app`, `src/components/stage-scope.ts` (new, internal):

```ts
export const PICTURE_ATTRIBUTE = 'data-stage-picture'
export const WORKBENCH_SCOPE = '@scope (:root) to ([data-stage-picture] > *)'
export const VIEW_SCOPE = '@scope ([data-stage-picture] > *)'
export const GLOBAL_AT_RULES: readonly string[] // the names of the spec, with no '@'
/** True for a global at-rule of the spec. `hasBlock` is false for `@layer a, b;`. */
export const isGlobalAtRule: (name: string, hasBlock: boolean) => boolean
export const scopeCssText: (css: string, scope: string) => string
export interface RuleList {
  readonly cssRules: ArrayLike<{ readonly cssText: string; readonly cssRules?: ArrayLike<unknown> }>
  deleteRule(index: number): void
  insertRule(rule: string, index: number): number
}
export const scopeSheet: (sheet: RuleList, scope: string) => void
/** Scopes each style element in the picture now and after each change. Returns the stop function. */
export const scopeViewStyles: (picture: HTMLElement) => () => void
```

`scripts/start.ts`: `viewScopePlugin(folder: string | undefined): Plugin` (internal).

## Examples

Input of `scopeCssText` with the view scope:

```css
@font-face {
  font-family: Pix;
  src: url(pix.woff2);
}
button {
  background: red;
  font-size: 40px;
}
body {
  overflow: hidden;
}
@keyframes spin {
  to {
    rotate: 1turn;
  }
}
@media (width > 600px) {
  .a {
    color: blue;
  }
}
```

Output:

```css
@font-face {
  font-family: Pix;
  src: url(pix.woff2);
}
@scope ([data-stage-picture] > *) {
  button {
    background: red;
    font-size: 40px;
  }
  body {
    overflow: hidden;
  }
}
@keyframes spin {
  to {
    rotate: 1turn;
  }
}
@scope ([data-stage-picture] > *) {
  @media (width > 600px) {
    .a {
      color: blue;
    }
  }
}
```

Tailwind input `@layer base { *, ::before { margin: 0 } }` with the workbench scope gives `@layer base { @scope (:root) to ([data-stage-picture] > *) { *, ::before { margin: 0 } } }`.

## UI

No new look and no new component. The workbench and the picture look as before, except that the content of a view gets no preflight and no class of the workbench (D1). The specimens of the run controls change only their markup (D7). The keyboard and the focus do not change.

## Package Impact

| Package                            | Published | Bump  | Why                                    |
| ---------------------------------- | --------- | ----- | -------------------------------------- |
| `@thrashplay/wishem-workbench-app` | private   | patch | the scopes, the plugins, the attribute |

The changeset of each task names `@thrashplay/wishem-workbench-app` (patch).

## Rules of the tests

- Unit tests (vitest) test `scopeCssText`, `isGlobalAtRule`, and `scopeSheet` with a fake `RuleList`, and `scopeViewStyles` with a fake sheet through a spy. jsdom has no `@scope`, so no unit test reads a computed style.
- The browser tests are in `tests/stage-styles.guide.spec.ts` in the Playwright project `stage-fit` (add the file to its `testMatch`). They write views over `Count` and restore them, as `stage-fit.guide.spec.ts` does.
- The screenshot: `expect(page).toHaveScreenshot('stage-styles-workbench.png', { mask: [stage] })` once with the view with no rule, and once with each view of the issue. All three compare with one baseline.
- Each browser task gives the result line of 5 runs of its project (3 plain, 2 with `under-load.mjs`).

## The test guide

### Step 1: the text path

`pnpm --dir nodejs/wishem/workbench-app exec vitest run src/components/stage-scope.test.ts` passes. `vite build --mode style-guide` gives a CSS file in which each style rule is in `@scope (:root) to ([data-stage-picture] > *)`.

### Step 2: the views of the issue in the browser

In the guide of the milestone, after "The limits of the closed area": a section "The styles of a view". It uses the folder and the start command of "The stage is a closed area" and writes these views over `Count`: the `button` rule with a button, the `body { overflow: hidden }` rule, a `.text-fg { color: red }` rule, an element with the class `bg-accent`, a `@font-face` with a font of the sample product, and a CSS file `look.css`. After each one: the result.

### Step 3: the same steps as a program

`pnpm --dir nodejs/wishem/workbench-app run test:ui --project=stage-fit` passes.

## Risks / Trade-offs

- [The Vite 8 CSS minifier drops or changes `@scope`] → task 1 probes the built CSS before it goes on. On a fault, the task stops and reports it.
- [A view loses the Tailwind preflight, so its look changes] → it is the rule of the spec. Screenshot baselines that show a product view get an update in task 4 with the reason.
- [The global at-rules of a view keep names that the workbench uses, for example `@keyframes spin`] → a known limit, in the spec and in the guide.
- [Each child of the picture is a scope root, so a sibling combinator between two views works] → harmless; the scope is per view tree.

## Migration Plan

No data. The rule applies at the next start of the workbench.

## Follow-up

- The limits of the spec (`link` sheets, `@import`ed sheets, hoisted styles) can get a follow-up issue in `[WSH] Script security`. The finisher creates it.
