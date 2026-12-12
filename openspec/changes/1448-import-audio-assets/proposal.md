---
issue: https://github.com/twin-digital/opus/issues/1448
milestone: https://github.com/twin-digital/opus/milestone/10
---

# Proposal

## Why

No path brings an audio file into a product. The import of the workbench accepts only PNG, JPEG, and WebP images. In the hands-on test #1382, music from a file was the only part that did not work. The agent also told the designer to import an audio file, and the import refused it (#1431). The milestone "Sound and music" needs audio assets before a sound output can play them.

## What Changes

- The bytes of an OGG, MP3, or WAV file get the media type `audio/ogg`, `audio/mpeg`, or `audio/wav` from their first bytes. The byte index holds this media type and the size.
- The import route of the workbench process accepts the three audio types. A body whose bytes are not of the type of the request (for example a PNG with the name `x.ogg` and `Content-Type: audio/ogg`) is refused.
- Only the route refuses a PNG with the name `x.ogg`. The page never sets the type of a file from its name, so it imports that file as an image, as it imports a PNG name with JPEG bytes as a JPEG. This is the reading of acceptance test 2 of #1448 (see D3 of the design).
- The page imports OGG, MP3, and WAV files by the drop and by the button. The button is `Import files`. The file picker offers the six import types.
- An audio file becomes an asset with the first component type that has a `bytes` field that accepts its media type, for example `audio/*`.
- A product with no type for an audio file gets a message with the wish that adds a sound type. A new project has the component type `Sound` (a `bytes` field that accepts `audio/*`) next to `Image`, so a designer can import a sound by hand with no wish.
- The size limit of 32 MiB applies to audio files, with the message `The file has more than 32 MiB.`
- The assets section shows an audio asset with its name and no thumbnail.
- A build serves the bytes of an audio asset at `/bytes/<hash>` with its media type.
- The system prompt and the topic `assets` of the agent name the six media types that the import accepts, and tell the agent how to make a sound type. This corrects #1431.
- This change plays no sound. A sound output is later work of the milestone.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/host-nodejs/byte-storage`: the entry of an OGG, MP3, or WAV file comes from its bytes; the requirement "The entry of other bytes" names the bytes with no audio signature.
- `wishem/design-system/component-catalog` and `wishem/workbench/product-panel`: the button text `Import files`.
- `wishem/workbench/import`: the route and the page accept the three audio types; the message of a missing sound type; the button text; the build of an audio asset.
- `wishem/distribution/project`: a new project has the component type `Sound` next to `Image`.
- `wishem/agent/guide`: the prompt and the topic `assets` name the six import types and the sound type.

## Impact

- Packages: `core` (the audio signatures), `host-nodejs` (the entry of bytes), `workbench-app` (the route, the page, the style guide), `workbench-archive` (the new project), `agent` (the prompt and the guide), `product-build` (a test only).
- A new dev dependency `wasm-media-encoders` in the catalog. Tests use it to make new OGG and MP3 files at run time. No audio file is copied from a game of the owner.
- UI: one button text and the `accept` list of the file input. No new component and no new token.
