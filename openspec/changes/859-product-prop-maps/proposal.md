---
issue: https://github.com/twin-digital/opus/issues/859
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A sidecar of a view needs a prop map (#842). While the workbench runs, only the sidecars of the workbench views get their prop map. A sidecar of a product view gets no prop map:

- With `--product-views`, the `start` script does not run the generator on the product views folder. The person runs the `generate` command by hand.
- The installed workbench (`wishem workbench` of a project) has no generator. The designer writes the prop map by hand, and the designer guide tells the designer to do this.

The usability review #1613 (findings F2 and F4, change 4) says that a person never writes a prop map by hand. #1667 (`New script` and `New view`) needs this change.

## What Changes

- The generator of `@thrashplay/wishem-renderer-react/view-types` gets the option `types`. With `types: false`, the generator writes only the prop maps of the sidecars. It writes, changes, and removes no `.view.gen.ts` file.
- While the `start` script of `workbench-app` runs with `--product` and `--product-views`, it writes the prop map of each product sidecar that has no prop map. It uses the definitions of the part `product`. It runs at the start, after each change of the product definitions, and after each change of a product sidecar. The terminal lines start with `wishem: product: `.
- `wishem workbench` of a project gives the product views to the `start` script, so the installed workbench also writes the prop maps of the product sidecars.
- The designer guide loses the sentence that tells the designer to write the map by hand. The guide tells that the workbench writes the map of a new sidecar.

Not in scope:

- The generated types of the props of a product view (`.view.gen.ts`). Issue #733 holds them.
- The prop maps of the product scripts. The comment of 2026-11-29 on #859 names this gap. It is a different issue.
- `New script` and `New view` (#1667).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/renderer-html/view-types`: the generator option `types`, and the prop maps of the product views while the workbench runs.
- `wishem/distribution/project`: the workbench of a project writes the prop map of a new product sidecar.

## Impact

- `@thrashplay/wishem-renderer-react` (published): a new optional field of `ViewTypesOptions`. Minor.
- `@thrashplay/wishem-workbench-app` (private): the keeper of the product views in `scripts/start.ts`. Minor.
- `@thrashplay/wishem` (`workbench-archive`, private): a guide test, and the designer guide of the release. Patch.
- `nodejs/wishem/docs/designer-guide.md`.
