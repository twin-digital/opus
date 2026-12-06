# @thrashplay/wishem-pixi-page

## 0.1.2

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [6576e6c]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [048598d]
- Updated dependencies [048598d]
- Updated dependencies [067484d]
- Updated dependencies [067484d]
  - @thrashplay/wishem-core@0.3.0
  - @thrashplay/wishem-hub@0.3.0
  - @thrashplay/wishem-clock@0.1.2
  - @thrashplay/wishem-renderer-pixi@0.2.1

## 0.1.1

### Patch Changes

- 277a081: The PixiJS page server passes `/bytes/<hash>` to its construct, through `browser-server`.
- 44d040b: The PixiJS page draws the image of a `Sprite` component with the view `Sprite` of the sample product.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [277a081]
- Updated dependencies [277a081]
- Updated dependencies [44d040b]
- Updated dependencies [44d040b]
- Updated dependencies [44d040b]
- Updated dependencies [44d040b]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [77e0aa0]
- Updated dependencies [dc1fdb5]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
  - @thrashplay/wishem-hub@0.2.0
  - @thrashplay/wishem-clock@0.1.1
  - @thrashplay/wishem-core@0.2.0
  - @thrashplay/wishem-renderer-pixi@0.2.0

## 0.1.0

### Minor Changes

- ced6862: New private package: the PixiJS page and its construct in a Node.js process, started together by one `start` command.
- f90da5b: The package does not start a construct and has no `--paused` option. The option `--hub-port` names the construct to draw. The default port is 4750.

### Patch Changes

- 5ea9a44: The page keeps the same subsystem IDs when its link connects again.
- 1df30bf: The start scripts of the PixiJS page and the workbench stop with exit code 0 on a terminate signal that arrives during the start.
- 178ea42: The browser server and the page server come from one shared package. No behavior of a test server changes.
- 23a7fd2: The PixiJS page server prints one short line when no construct answers the link. It prints no Vite stack trace at each retry. A reset of the link by the browser prints nothing. A plain HTTP request to `/link` gets status 502.
- cb53122: The `ClearColor` view fills the viewport with `#ff00ff` when the color is missing or is not `#rrggbb`. The React page, the PixiJS page, and the Godot application draw the same picture.
- b18ab9a: The PixiJS page now reloads when the browser restores it from the back/forward cache.
- 6518718: The test of the start script waits for the line of the hub port before it reads the output.
- f9d40ec: The model folders and the constructs use the new form of the model.
- 69d5669: The sidecars hold their prop maps.
- 95ac750: The sample constructs run the scripts of the sample product.
- d04cdf9: The PixiJS construct runs its color behavior in the update subsystem.
- Updated dependencies [5ea9a44]
- Updated dependencies [5ea9a44]
- Updated dependencies [139b3cd]
- Updated dependencies [139b3cd]
- Updated dependencies [d823333]
- Updated dependencies [421d784]
- Updated dependencies [ced6862]
- Updated dependencies [ced6862]
- Updated dependencies [d107430]
- Updated dependencies [21834a2]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [ea8b458]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [7a9e129]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [b36bb42]
- Updated dependencies [58e0189]
- Updated dependencies [df7c5ea]
- Updated dependencies [46d64c9]
- Updated dependencies [68b689d]
- Updated dependencies [3adc5a1]
- Updated dependencies [fa9b43c]
- Updated dependencies [fa9b43c]
- Updated dependencies [64efce8]
- Updated dependencies [51689f8]
- Updated dependencies [a6b3ba2]
- Updated dependencies [3b8b801]
- Updated dependencies [3b8b801]
- Updated dependencies [72c64c2]
- Updated dependencies [bb32932]
- Updated dependencies [19f055c]
- Updated dependencies [96c1755]
- Updated dependencies [60c13b1]
- Updated dependencies [b19239f]
- Updated dependencies [dbd9333]
- Updated dependencies [2562f8e]
- Updated dependencies [76f7321]
- Updated dependencies [dacd357]
- Updated dependencies [0cba44c]
- Updated dependencies [f92552b]
- Updated dependencies [046306c]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [69d5669]
- Updated dependencies [95ac750]
- Updated dependencies [3717332]
- Updated dependencies [3717332]
- Updated dependencies [3717332]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [3023a65]
- Updated dependencies [73432e7]
- Updated dependencies [52d739c]
- Updated dependencies [37070eb]
- Updated dependencies [fcf369e]
- Updated dependencies [bdbc697]
- Updated dependencies [86b2e37]
- Updated dependencies [5888d4b]
- Updated dependencies [ecc7fc3]
- Updated dependencies [274f162]
- Updated dependencies [21aa38f]
- Updated dependencies [ecc7fc3]
- Updated dependencies [b655a01]
- Updated dependencies [b7d80d7]
- Updated dependencies [24b02f3]
- Updated dependencies [cbbd4e9]
- Updated dependencies [24fbcff]
- Updated dependencies [3197928]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [86b2e37]
- Updated dependencies [b655a01]
- Updated dependencies [4cbfd1c]
  - @thrashplay/wishem-hub@0.1.0
  - @thrashplay/wishem-core@0.1.0
  - @thrashplay/wishem-clock@0.1.0
  - @thrashplay/wishem-renderer-pixi@0.1.0
