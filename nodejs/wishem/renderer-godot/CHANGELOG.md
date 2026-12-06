# @thrashplay/wishem-renderer-godot

## 0.2.1

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.

## 0.2.0

### Minor Changes

- 277a081: The GDScript remote port has `bytes_url(hash)`, which gives the URL of the bytes of a content hash.

### Patch Changes

- 44d040b: The packages use the new versions of `renderer-react`, `renderer-pixi`, and `sample-product`, which draw the images of assets.
- 77e0aa0: Read a model or the props of a model with a `component` field.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- dc1fdb5: Build the Docker image on a Node.js 26 base image. The images that use pnpm install corepack with npm.

## 0.1.0

### Minor Changes

- d107430: Add the Godot renderer: a Godot application that reaches a hub through the link with a GDScript client, draws the `ClearColor` view, runs in a Docker container, and has the commands `start`, `godot`, and `test:godot`.
- f90da5b: The package does not start a construct. The script `start` and the export `startGodotConstruct` are removed. The default hub port is 4750.
- cafc9ae: Add `exportGodotPack`, and write screenshots only with the argument `--shots`.
- f9d40ec: One node for each enabled component, in the order of the components, and the component in `entity_at`.
- 69d5669: A Godot view gets its props from the prop map of its sidecar, and a change of a label does not change them.

### Patch Changes

- f90da5b: `runGodot` removes only the old containers that have the same shot folder. Two runs with different shot folders no longer remove the container of each other.
- 214862c: Accept the field type `reference-list` and give its value to a view as a list of IDs.
- 68b689d: The reference client and the GDScript client close the link for malformed messages. `LINK.md` states the rules.
- 9410938: The Godot renderer writes a warning for a label that gives an empty name.
- 9410938: The Godot renderer writes a warning for two labels that give the same name.
- 9410938: The Godot renderer writes a warning for a sidecar whose component type has no definition.
- 7a52830: Close the link when the hub sends a `result` that the contract of the link calls malformed.
- cb53122: The `ClearColor` view fills the viewport with `#ff00ff` when the color is missing or is not `#rrggbb`. The React page, the PixiJS page, and the Godot application draw the same picture.
- e3c70bf: The check for a left Godot container counts only the containers of its own test.
- 95ac750: The sample constructs run the scripts of the sample product.
- 913ad96: Limit `docker build` of the Godot image to 15 minutes.
- 913ad96: Log a line when Docker does not remove the container of a Godot pack export.
- 913ad96: Remove the stage folder and the container of a Godot pack export that SIGINT or SIGTERM stops.
- 913ad96: Say in the error of a failed image build that the build stops at the limit of 15 minutes.
- 913ad96: Keep the caller listeners of SIGINT and SIGTERM in charge of the stop: `exportGodotPack` raises the signal again only when no other listener remains.
- 913ad96: Log a container that `exportGodotPack` does not remove after a stop signal.
