# @thrashplay/wishem-sample-product

## 0.2.1

### Patch Changes

- 6576e6c: Update the dependents of the packages that keep the code in the state. The documents describe the code parts, the code storages, and the replaced files.
- 4af2210: Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.
- 7045790: Update the dependents of the packages that add the field type `asset-list`.
- 048598d: Update the dependents of the packages that keep the package files in the state.
- 067484d: Update the dependents of the packages that add the field type `image-list`.
- Updated dependencies [6576e6c]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [edabd3e]
- Updated dependencies [98c27b6]
- Updated dependencies [7045790]
- Updated dependencies [7045790]
- Updated dependencies [048598d]
- Updated dependencies [067484d]
  - @thrashplay/wishem-core@0.3.0

## 0.2.0

### Minor Changes

- 44d040b: The model of the sample product has the types `Image` and `Sprite`. The root entry exports `IMAGE_TYPE`, `IMAGE_BYTES_FIELD`, `SPRITE_TYPE`, and `SPRITE_IMAGE_FIELD`.
- 44d040b: The sample product has the React view `Sprite`, which draws the image of an asset.
- 44d040b: The sample product has the PixiJS view `Sprite`, which draws the image of an asset.

### Patch Changes

- 277a081: Update the dependencies on `hub`, `host-nodejs`, `construct-manager`, and `product-build`, which serve bytes.
- 8542ec9: The generated script types of the sample product hold `Refs`.
- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- 08fa274: The generated script types hold the type of the custom handlers.
- Updated dependencies [277a081]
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
- Updated dependencies [dc1fdb5]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
- Updated dependencies [1a942a6]
  - @thrashplay/wishem-core@0.2.0

## 0.1.0

### Minor Changes

- 139b3cd: New private package: the sample product, with a model of a color and a count, and a rule that adds 1 to the count at each tick.
- d823333: Export `wrapStore`, the rules of the product for a product construct.
- 421d784: React views for the color and the count: `ClearColor` and `Count`.
- f90da5b: New exports `colorBehavior` and `COLORS`. A product construct with the sample product changes its color at each tick.
- 9708c13: The count of the sample product is a number. The count rule adds 1 to each count that is a number.
- cb53122: Add the subpath export `color-cases` with `COLOR_CASES` and `FALLBACK_COLOR`. `COLOR_CASES` is the table of values that are colors and values that are not. `FALLBACK_COLOR` is `#ff00ff`.
- f9d40ec: The exports `COUNTER_COMPONENT` and `COLOR_COMPONENT`.
- 95ac750: Breaking: the count and the color are the scripts `Count` and `Color`, and the export `behaviors` is removed.
- d04cdf9: The sample product exports `countBehavior` and the list `behaviors` in place of `withCountRule` and `wrapStore`.

### Patch Changes

- 7328c0a: Add tests for the count behavior and the root entry of the sample product.
- 532c324: Test that the color behavior keeps each field that is not the color.
- cf2c8d6: Test of the table `COLOR_CASES` checks each case of the design, with the type of its value.
- f9d40ec: The model folders and the constructs use the new form of the model.
- 69d5669: The sidecars hold their prop maps.
- Updated dependencies [5ea9a44]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [214862c]
- Updated dependencies [f70b6b9]
- Updated dependencies [df7c5ea]
- Updated dependencies [46d64c9]
- Updated dependencies [51689f8]
- Updated dependencies [bb32932]
- Updated dependencies [19f055c]
- Updated dependencies [dacd357]
- Updated dependencies [0cba44c]
- Updated dependencies [f92552b]
- Updated dependencies [046306c]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
- Updated dependencies [f9d40ec]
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
- Updated dependencies [37070eb]
- Updated dependencies [5888d4b]
- Updated dependencies [ecc7fc3]
- Updated dependencies [274f162]
- Updated dependencies [21aa38f]
- Updated dependencies [ecc7fc3]
- Updated dependencies [b655a01]
  - @thrashplay/wishem-core@0.1.0
