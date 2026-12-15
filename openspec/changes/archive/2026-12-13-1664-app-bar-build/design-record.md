# Design record

No implementer needs this file. It records the options of the look and the reasons of the planner.

## The look of the app bar

1. **Chosen.** The name after the title (`wishem. / my-game`), the menu button `Project` at the end of the bar, the running mark beside it, and the result line under the bar. Reason: the result line uses the place and the form of the alert of `Reset title`, and the bar keeps one row.
2. The name as a second line under the title. Not chosen: the bar has a height of 48 pixels, and a second line needs a taller bar in each specimen.
3. The result in a toast. Not chosen: the catalog has no toast, and a toast that goes away hides the failure lines.

## The place of the part `build`

The part is in `product-build` (subpath `part`) and not in `workbench-app`, because it describes a product build and the page and the runner both import it. The subpath has no Node.js import, so the page bundle stays browser-safe.

## The output folder

`wishem build` has no default `--out`. `build/<project name>` is the folder of the designer guide (steps 6 and 7, "Build your product"), and `replace` lets a second build from the page replace the first one with the safe swap of `buildProduct`.
