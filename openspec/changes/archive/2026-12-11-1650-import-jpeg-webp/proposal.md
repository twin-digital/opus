---
issue: https://github.com/twin-digital/opus/issues/1650
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A designer can import only a PNG file as an image asset. The page refuses a JPEG file and a WebP file with `Only a PNG file can be imported.` (finding F14 of the review #1613). Photos and exported art are often JPEG or WebP files.

## What Changes

- The page reads the media type of each file from its first 12 bytes, not from the file name: `image/png`, `image/jpeg`, or `image/webp`. These three types are the import types.
- The page puts the file in the first `bytes` field that accepts its media type. A file of a different type, or of a type that no field accepts, gets a result that names the import types that the product accepts. With no such type, the result tells the designer to make an image type.
- The route `POST /import` accepts `Content-Type` `image/png`, `image/jpeg`, and `image/webp`. The bytes must have the type of the request. The limits of the size stay. The stem of a name loses a last `.png`, `.jpg`, `.jpeg`, or `.webp`.
- The button `Import PNG` becomes `Import images`. The file dialog shows the three types.
- The type `Image` of a new project keeps `accept: ["image/*"]`. It already accepts the three types.
- The React renderer, the page of a build, and the PixiJS page draw the three types with no new code. New tests show it.
- The designer guide, the README of `workbench-app`, and the test guide of the milestone give the import types.

Out of scope: an audio file (#1448), a sprite sheet, an SVG file, a GIF file, and the Godot application.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/import`: the route and the page accept the three import types; the target field and the texts of a refusal follow the media type.
- `wishem/design-system/component-catalog`: the import controls show `Import images`.
- `wishem/workbench/product-panel`: the focus scenario names `Import images`.

## Impact

- `@thrashplay/wishem-workbench-app` (private): `src/tools/import-type.ts`, `upload.ts`, `import-queue.ts`, `use-import.ts`, `components/ImportControls.tsx`, `scripts/import-bytes.ts`, the style guide, the tests, the README.
- `@thrashplay/wishem-product-build` (private): tests only, with a patch changeset.
- `@thrashplay/wishem-renderer-pixi` (private): tests only, with a patch changeset.
- Each dependent of these three packages: a patch changeset.
- Docs: `nodejs/wishem/docs/designer-guide.md`, `concepts.md`, `glossary.md`, `docs/milestones/manual-game-creation-r1.md`, `docs/milestones/assets.md`, `docs/architecture/` (`README.md`, `render.mjs`, and the SVG files of the page components).
