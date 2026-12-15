---
issue: https://github.com/twin-digital/opus/issues/2314
milestone: https://github.com/twin-digital/opus/milestone/58
---

# Proposal

## Why

The workbench draws all custom views in one strip above the main area, and the strip has at most 30 % of the window height. Trial designers could not see their tools in it (pilot c02 and run 1 of the change trial). In run 1, the designer made a wish for tabs and a large view. The owner approved the design of tabs on 2026-12-13.

## What Changes

- **BREAKING** (private package): the area `Workbench views` above the main area is removed.
- The left column of the page is a tab list with one tab panel: `Game` first, then one tab for each tool, then `Packages` and `Settings`.
- `Game` holds the product panel (the entities, the inspector, the assets) and the component type panel, as they are now.
- Each tool is one top-level entity of the workbench model that draws a view. Its tab has the name of the entity, else the label of the component type of its first view. An entity that a tool holds through a reference draws in the tab of its holder.
- When a tool appears that is new in the browser tab session, the page selects its tab, also after the reload that a view write causes.
- `Packages` and `Settings` are tabs and do not fold. The layout record keeps the selected tab and drops the two folds.
- Each tab panel stays mounted, so a change of tab keeps the selection and each value that a person did not send. Each tab panel scrolls by itself, and the stage stays in place.
- Tabs that do not fit go into a menu `More`, which works with the keyboard.
- A view that fails shows its error in its own tab.
- The entities with a view of a built-in component type (the app bar) stay in one line above the main area.
- `Larger stage` hides the tab column, as it hides the left column now. The handle `Panel width` stays. A narrow window keeps one column with the same tabs.
- The toolkit `Tabs` gets a mode that fills its container and the menu `More`. The React renderer can draw only a list of top-level entities.
- The agent guide (`view-api`) and the designer guide describe the tabs.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/page-layout`: ADDED requirements for the tabs, the tool tabs, the menu `More`, the app bar line, and the selected tab; MODIFIED "The width of the panels", "The larger stage", "The page keeps its layout", "The narrow page", "The layout with a keyboard and a screen reader"; REMOVED "The panels Packages and Settings fold" and "The area of the workbench views is bounded".
- `wishem/workbench/packages-panel`: MODIFIED "The panel is in the main area" (the panel is the tab `Packages`).
- `wishem/design-system/component-catalog`: ADDED requirements for the tabs that fill their container and for the menu `More`.
- `wishem/renderer-html/renderer`: ADDED requirements for a draw of a list of top-level entities and for the list of the drawn entities.
- `wishem/agent/guide`: ADDED a requirement that the topic `view-api` gives the tab of a workbench tool.

## Impact

- `nodejs/wishem/ui`: `Tabs` (fill mode, menu `More`).
- `nodejs/wishem/renderer-react`: the prop `entities` of `Renderer` and the function `drawnEntities`.
- `nodejs/wishem/workbench-app`: `Page.tsx`, the layout record, `main.tsx`, `PackagesTool`, `SettingsTool`, the style guide, the UI specs that reach a workbench view or the panels `Packages` and `Settings`, a new tab guide spec, and the README.
- `nodejs/wishem/agent`: the guide topic `view-api`.
- `nodejs/wishem/docs/designer-guide.md`.
- No change to the link, the hub, the model, or a stored file of a project. No new package and no new dependency between packages.
