# Design record

Text that no implementer needs. The implementers read design.md.

## The outline

The planner wrote this outline before the design (rule "The size of a plan").

Parts:

- A. The scope of the workbench CSS. A Vite plugin puts each style rule of `theme.css` (the Tailwind output) in `@scope (:root, [data-stage-workbench]) to ([data-stage-picture] > *)`. Top-level at-rules stay outside. The plugin recurses into `@layer` blocks.
- B. The scope of the CSS of a view. A `MutationObserver` on the picture puts each style rule of a `style` element of a view in `@scope ([data-stage-picture] > *)`, through the CSSOM. A Vite plugin of `start.ts` does the same for a CSS file in the product views folder.
- C. The proof. Playwright tests on the server `stage-fit`, a screenshot of the workbench with a masked stage, the test guide of the milestone, and the specification.

Seams: one pure module `stage-scope.ts` (the selectors, the list of the global at-rules, `scopeCssText`, `scopeSheet`). Parts A and B use it. The attribute `data-stage-picture` of `StageFrame` joins them.

Tasks:

1. The scope module and the scope of the workbench CSS (Vite plugin, attribute on the picture, style guide specimens with inline styles, a probe of the built CSS).
2. The style elements of a view (the observer in `StageFrame`, unit tests with fake sheets).
3. The CSS files of the product views folder (a plugin in `start.ts`).
4. The browser tests, the screenshot, and the test guide of the milestone.

Dependencies: 2 and 3 need 1. 4 needs 2 and 3.

Decomposition (rule 2): 4 tasks. No part can merge alone with value: part A without part B leaves `body { overflow: hidden }` and the button rule of the issue open, and both parts use one module. So the planner goes on to the full plan.

## Alternatives

The lead flow rejected these in the issue comment of #1660: a shadow root (it breaks the DOM queries and the CSS-in-JS of views), a frame (#764), and written limits only.

The planner rejected these:

- A text rewrite of `style.textContent` in the page. React keeps references to the text nodes of a `style` element with more than one child. A rewrite breaks the next update of React. The CSSOM change does not touch the DOM.
- A sibling `style` element with the scoped copy. An extra node in a parent that React owns can break the reconcile.
- The picture element as the scope root of a view. The root is in its own scope, so a rule `div { padding: 50px }` of a view would change the picture box.
- `to ([data-stage-picture])` as the limit of the workbench. The limit element is out of scope, so the Tailwind classes of the picture would stop.
- A PostCSS dependency for the text path. A top-level splitter of about 60 lines is enough, and the change adds no dependency.
