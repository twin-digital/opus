---
issue: https://github.com/twin-digital/opus/issues/842
milestone: https://github.com/twin-digital/opus/milestone/24
---

# Proposal

## Why

Each renderer gets the name of a prop from the current label of its field. When the designer changes a label, the name of the prop changes, and each view that uses the old name breaks. The owner decided in #839 ("Prop names", **Agreed**) that a sidecar maps the name of each prop to the ID of a field, so that a change of a label does not break code. The scripts of #843 use the same map, so the form of the map must exist first.

## What Changes

- **BREAKING** A sidecar of a view holds a third entry, `props`, the **prop map**: an object that maps the name of each prop to the ID of a field. Example: `{ "kind": "react", "componentType": "ct_…", "props": { "color": "fld_…" } }`. A name has ASCII letters and digits only, and starts with a letter.
- The React renderer, the PixiJS renderer, and the Godot renderer give a view one prop for each name of its prop map, with the value of the field that the map names. They do not use the label of a field. A sidecar of their kind that has no prop map, or a prop map that is not correct, is an error.
- `wishem.setField(name, value)` of a React view finds the field through the prop map.
- The generator (`generateViewTypes`) writes the prop map of each sidecar that has none, from the labels of the fields, for a sidecar of each kind. It never changes a prop map that exists. A label that gives no usable name stops the write of that prop map, as it stops the generated file today.
- The generated types of the props (`*.view.gen.ts`) have one member for each name of the prop map.
- The warnings of a view report a name of the prop map whose field the definition does not have (`field-not-defined`), in the three renderers. The React renderer also warns about a reserved name in the prop map. The renderers no longer warn about two labels that give one name, or about a label that gives an empty name, because a label no longer gives the name of a prop. The generator keeps these errors for a new prop map.
- The generator warns about a field that the prop map does not name.
- Each sidecar in the repository gets its prop map: the views of `sample-product`, `workbench-app`, `three-renderers`, `pixi-page`, and `renderer-godot`, and the test sidecars of `renderer-godot`.
- The end-to-end test of the three renderers shows that a label that gives an empty name does not change the picture.
- The blueprint (`glossary.md`, `concepts.md`) and the architecture document describe the prop map.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/renderer-html/views`: the sidecar has a prop map; a view gets its props by the names of the map; `setField` uses the map; the warnings of the map replace the warnings of the labels.
- `wishem/renderer-html/view-types`: the generator writes the prop map of a new sidecar, keeps a prop map that exists, and writes the members of the generated types from the map.
- `wishem/renderer-pixi/renderer`: the PixiJS sidecar has a prop map; a PixiJS view gets its props by the names of the map; the warning of a name whose field does not exist replaces the warnings of the labels.
- `wishem/renderer-pixi/page`: the sidecar of the `ClearColor` view holds its prop map.
- `wishem/renderer-godot/renderer`: the Godot sidecar has a prop map; a Godot view gets its props by the names of the map; the warning of a name whose field does not exist replaces the warnings of the labels.
- `wishem/renderer-godot/application`: the sidecar of the `ClearColor` view holds its prop map.
- `wishem/renderers/sample-construct`: a label that gives an empty name does not change the picture.
- `wishem/renderers/end-to-end-test`: the last step of the fallback colors checks that a new label keeps the color.
- `wishem/sample-product/model`: the sidecars of the views hold their prop maps.

## Impact

- Code: `renderer-react` (`sidecar.ts`, `field-names.ts`, `collect-views.ts`, `Renderer.tsx`, `view-tools.ts`, `hold.ts`, `view-warnings.ts`, `view-types.ts`, `index.ts`), `renderer-pixi` (`sidecar.ts`, `collect-views.ts`, `renderer.ts`, `view-warnings.ts`, `types.ts`, `index.ts`; `field-names.ts` is removed), `renderer-godot` (`godot/wishem/views.gd`, `view_warnings.gd`, `renderer.gd`, and the GDScript tests and fixtures), `workbench-app` (`scripts/generate.ts`, `scripts/start.ts`, tests), `three-renderers` (the end-to-end test), and the test fixtures of `product-build`.
- Data: each `*.view.json` file of the repository. A sidecar of a product outside the repository needs its prop map: run the `generate` script of `workbench-app` with `--model` and `--views` on its folder.
- Documents: the READMEs of the changed packages, `nodejs/wishem/docs/glossary.md`, `concepts.md`, `architecture/README.md`, and `architecture/render.mjs` (the text of two components).
- No package, process, relationship between packages, or port is added or removed.
- #843 uses the prop map and the function that makes a new prop map for the sidecar of a script.
