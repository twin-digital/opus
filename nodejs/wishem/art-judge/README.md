# @thrashplay/wishem-art-judge

The art judge scores a set of PNG art files against a design brief, for the asset designer trial. The same input gives the same fixed measures (Part H). The package is private.

This section covers the inputs. The commands come in later sections.

## Inputs

The judge reads three inputs. An input with a fault stops the command with exit code 1 and a message `<file>: <fault>`, for example `brief.json: palette has no colour`.

### The set folder

One PNG file `<slot name>.png` for each slot. A slot with no file is `missing`. A file that no slot names goes to `ignored` and no measure reads it. Each PNG kind (grey, grey-alpha, RGB, palette, 8-bit, 16-bit) is read as RGBA 8-bit.

### The manifest

`asset-slots.json` lists the slots. A name is kebab-case and unique. Width and height are whole numbers from 1 to 4096.

```json
{ "slots": [{ "name": "player-ship", "width": 16, "height": 16, "description": "The ship of the player." }] }
```

The example [`fixtures/asset-slots.json`](./fixtures/asset-slots.json) holds 10 slots.

### The brief

`brief.json` holds the palette (1 to 256 colours as `#rrggbb`), `pixelScale` (1 to 8), `outline.rule` (`required` or `none`, with an optional `outline.colour`), `light` (`top-left`, `top`, `top-right`, `left`, `right`, `bottom-left`, `bottom`, or `bottom-right`), `mood`, `background` (the name of the background slot), `slots` (the words of each slot, one entry for each manifest slot), and the optional `permit.halfAlpha` and `permit.blend` (lists of slot names).

The example [`fixtures/brief.json`](./fixtures/brief.json) has a palette of 16 colours, the scale 1, the outline `required`, and the light `top-left`.
