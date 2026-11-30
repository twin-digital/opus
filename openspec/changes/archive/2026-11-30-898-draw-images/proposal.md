---
issue: https://github.com/twin-digital/opus/issues/898
milestone: https://github.com/twin-digital/opus/milestone/26
---

# Proposal

## Why

A product model holds images as assets, and each process of Wishem serves their bytes by hash (#897). No view can draw an image: a view gets only the ID of an asset, and no renderer gives it the hash, the URL, or a texture. A person who puts an image in a product sees nothing. This change gives the views of React and PixiJS what they need, and proves it with a view of the sample product.

## What Changes

- **React views read assets.** The prop `wishem` gets `assetComponent(asset, componentType)`, which gives an enabled component of an asset, and `bytesUrl(hash)`, which gives the URL of bytes for the page. A view puts the URL in an `<img>`.
- **PixiJS views get textures.** The function `update` of a PixiJS view gets a fourth argument with `assetComponent` and `texture(hash)`. The renderer loads, checks, shares, and releases the textures. A view keeps its picture while a new version loads.
- **The bytes are not trusted.** The PixiJS renderer checks the hash, the media type, the size, and the dimensions, and limits the loads, the hashes, and the pixels at one time.
- **The sample product has an image.** It gets the component types `Image` and `Sprite`, a React view, and a PixiJS view for `Sprite`. It gets no asset. The stage, the React page, the PixiJS page, and the product page draw a `Sprite` with an image.
- **Documents.** The guide for agents, the concepts, the READMEs, and the component diagram of the page describe images.
- **Limits of the result.** PixiJS cannot draw an SVG image; React can. Godot draws no image (#899). A person adds an asset with a tool, an agent, or a file until #900. A view of PixiJS on a new link loads its images again.
- **Not in this change.** Godot, a user interface to import an image (#900), sprite sheets, animation, sound, and a change to the link or to the servers of bytes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/renderer-html/views`: A React view reads a component of an asset and gets the URL of bytes.
- `wishem/renderer-html/renderer`: The port that the renderer reads can give a URL of bytes.
- `wishem/renderer-html/react-page`: The React page draws the view `Sprite` of the sample product.
- `wishem/renderer-pixi/renderer`: A PixiJS view gets tools for assets, and the renderer loads, limits, and releases textures.
- `wishem/renderer-pixi/page`: The PixiJS page draws the view `Sprite` of the sample product.
- `wishem/sample-product/model`: The sample product has four component types and the views `Sprite`.
- `wishem/core/store`: A scenario names the number of component types of the sample product.
- `wishem/host-nodejs/cli`: The count lines of the sample product change.
- `wishem/workbench/start`: The list of the React views of the sample product changes.
- `wishem/workbench/mount`: The count of the component types of the sample product changes.
- `wishem/workbench/stage`: The stage draws images.
- `wishem/agent/guide`: The guide gives the tools for images.
- `wishem/agent/tool-server`: The result of the query of the sample product changes.
- `wishem/distribution/product-process`: The count line of the sample product changes.
- `wishem/distribution/product-page`: The product page draws images.
- `wishem/architecture/diagrams`: A label of the component diagram of the page changes.

## Impact

- Packages: `sample-product`, `renderer-react`, `renderer-pixi`, `pixi-page`, `three-renderers`, `agent` (guide texts), and the tests of `command`, `workbench-app`, `workbench-archive`, `product-build`, `construct-manager`.
- No new dependency of a runtime package, process, port, container, or data schema. `sample-product` gets two development dependencies (`@thrashplay/wishem-renderer-pixi`, `pixi.js`).
- The link protocol, the store inputs, and the servers of bytes do not change.
- Documents: `docs/concepts.md`, `docs/glossary.md`, `docs/designer-guide.md`, the milestone documents with counts, `docs/architecture/` (text, two diagrams), the READMEs of the packages, and `agent/guide/`.
