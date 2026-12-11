# Test guide: milestone "Static sprite pipeline"

This guide is the test plan of the milestone `[WSH] Static sprite pipeline` (milestone 23, marker issue #492). It lists each new feature. It shows each feature in steps that one person does alone, with the real agent and the real image service PixelLab.

The milestone lets a designer build a pipeline for static sprites with wishes. The agent builds each step. The milestone has these features:

1. A generator with a batch size and the list setting **all** makes 4 images of 32 by 32 pixels.
2. A step that cleans the alpha, a step that snaps to a palette, a step that measures the fill, and a step that selects the best image. Each is a component with a task.
3. **Generate** runs the chain. Each panel shows the images that it holds. A dropped image shows its reason. The product gets the selected image, and a sprite draws it.
4. A change of the palette runs the steps again. The service is not called.
5. A second **Generate** gives a list of 8 images. The steps use the cache for the images that they know.
6. A wish adds a step in the middle of the chain.
7. A write that enters a cycle is refused.
8. A rewind and a start do not call the service and do not run a step.

## How to read this guide

- A step has a command or an action. After it, the guide gives the result that you see.
- The writer did each step on `main` (commit `8fddd464a`) with real processes: the real `claude` agent and the real PixelLab service. The writer did the page actions in a browser that a program controls. The writer made 8 images. Each image costs about $0.01.
- The writer used a temporary folder and the ports 23976 and 23977 in place of the default ports.
- The agent writes its own words, step names, and panels. These differ on each run. The result lines name the parts that stay the same. The images from PixelLab differ on each run, so the numbers of changed pixels and the fill values differ too.
- A result marked "To check again after the change" depends on the views folder of the project. No run of `wishem workbench` with the views folder of the project checked it yet.
- "Terminal 1" runs the workbench. "Terminal 2" runs the other commands. Run each command from the root of the repository.

## What you need

- A Linux computer with Node.js 26, pnpm 11, Docker (only for a browser that a program controls), and a web browser.
- The command `claude` in the `PATH`, signed in. Each wish uses the usage of your account.
- The secret `pixellab` in `~/.config/wishem/secrets.json`. The test guide [Image generation](image-generation.md) shows how to add it.
- Internet access to the npm registry and to `api.pixellab.ai`.

### Install and build

```sh
pnpm install --frozen-lockfile
pnpm build --filter "@thrashplay/wishem..."
```

Result: the build ends with no failed task.

### The project and the workbench

In terminal 2:

```sh
export WISHEM="$PWD/nodejs/wishem/workbench-archive/bin/wishem.js"
S="$PWD/nodejs/wishem/sample-product"
mkdir -p /tmp/sprites && cd /tmp/sprites
node "$WISHEM" new game
cp -r "$S"/model/definitions/. game/product/model/definitions/
cp "$S"/model/state.json game/product/model/state.json
mkdir -p game/product/views/react
cp "$S"/views/react/{Sprite,ClearColor,Count}.{tsx,view.json} game/product/views/react/
cp "$S"/scripts/Count.{ts,script.json,script.gen.ts} game/product/scripts/
```

Result: the folder `/tmp/sprites/game` holds the product and an empty workbench.

In terminal 1, from the root of the repository:

```sh
export WISHEM="$PWD/nodejs/wishem/workbench-archive/bin/wishem.js"
node "$WISHEM" workbench /tmp/sprites/game
```

Result: the lines `wishem: the packages are installed`, `wishem: workbench views /tmp/sprites/game/workbench/views/react` and `wishem: workbench at http://127.0.0.1:5173/`. Open that page. Keep the command running to the end of the guide.

The panels of the agent are files in `workbench/views/react/` of the project, in `/tmp/sprites/game/workbench/views/react/`. The installed workbench gets no write.

The page shows the panels of the workbench above the product. If the button **Run** is under a panel, scroll the page.

## 1. The generator

1. In the wish box, type this wish and press Enter:

   `build me a panel that generates sprites with PixelLab. Make a batch of 4 images at each Generate, each 32 by 32 pixels, from the prompt: iron ring on a wall. Use the list setting all.`

   Result: after about 1 to 2 minutes, the terminal shows `wishem: agent: wish <id> done, <n> changes`. The reply says that the agent made a generator with the batch size 4, the size 32 by 32, a transparent background, and the list setting `all`. The agent also adds a select step `Latest` by itself, because the wish names no selection.

2. In the wish box, type `The generator has no panel yet. Add the panel view of the Generator: the prompt, a Generate button, the status, a Stop button, the newest image, and the number of candidates.` Press Enter.

   Result: the page shows a panel with the prompt `iron ring on a wall`, **Generate**, the status `IDLE`, and `0 candidates`. (The first wish can make this panel too.) To check again after the change.

## 2. The steps

Type each wish and press Enter. Wait for `done` in the terminal before the next wish.

1. `Add a step after the generator that cleans the alpha: each pixel of each image becomes fully opaque or fully transparent (alpha under 128 becomes 0, else 255). Make the generator's target this step. For now this step pushes into the Latest step.`

   Result: a card with the text `fast-png`, the range, the size, `INSTALL SCRIPT None in the package`, and the buttons **Allow** and **Deny**. Select **Allow**. The agent adds the package `fast-png` to the workbench, adds the step `CleanAlpha`, and sets the target of the generator. The panel `Packages` lists `fast-png`.

2. `Add a step after Clean Alpha that snaps to a palette: each color of each image becomes the nearest color of the palette. The palette is a field of this step, with the colors #1a1a1a #4a4a4a #7a7a7a #b0b0b0 #e0e0e0 #6b4f2a. The step notes the number of changed pixels of each image. Make the target of Clean Alpha this step, and this step pushes into Latest for now.`

   Result: a step `SnapPalette` with the field `palette`. Its notes use a name such as `snapped`.

3. `Add a step after Snap Palette that measures the fill: an image that fills less than 60 % of the frame (visible pixels, by alpha) is dropped, with the reason in its note. Make the target of Snap Palette this step, and this step pushes into Latest for now.`

   Result: a step `MeasureFill` with a field for the minimum fill.

4. `Add a step that selects the best image: the one with the fewest changed pixels in the Snap Palette step, among the images that are not dropped. It pushes that image into the image component of an asset of the product, like Latest does. Make it the target of the fill measure step, and make Latest no longer part of the chain.`

   Result: a step `SelectBest`. The reply says that `Latest` is not in the chain and is not deleted.

5. `Give each step of the chain (Clean Alpha, Snap Palette, Measure Fill, Select Best) a panel that shows the images that it holds, each with its notes. A dropped image shows its reason. Put the palette of Snap Palette and the minimum fill of Measure Fill in their panels as fields that I can change.`

   Result: each step has a panel with its status, its images, and its notes. The panels of Snap Palette and Measure Fill have a field. To check again after the change.

6. `Put a sprite on the stage that draws the image that Select Best pushed into the game.`

   Result: the product gets an entity `Sprite`. To check again after the change.

## 3. Generate

1. Select **Generate** in the panel of the generator.

   Result: the status shows `WORKING` and a line such as `generate · Image 1 of 4`. After about 60 seconds (4 images, one after the other) the status shows `IDLE` and `4 candidates`.

2. Look at the terminal.

   Result: one line `the task generate of <id> started` and `ended`, then one line `the task changed of <id> started` and `ended` for each step. The lines of the steps end with `(eachImage: 4 run, 0 from the cache)`. The select step adds an asset in the product.

3. Look at the panels.

   Result (to check again after the change): each of the first three steps shows `4 images`. Clean Alpha shows `cleaned: 0` for each image: PixelLab gives no pixel between opaque and transparent. Snap Palette adds `snapped: <n>` to each image. Measure Fill adds `fill: <n>`, and the panel of Select Best shows the images with a dropped reason, for example `Dropped: fill 20.8 % is below 60 %`. The writer got 3 dropped images and 1 selected image (`snapped: 663`, `fill: 64.7`).

4. Select **Run** above the stage.

   Result: the column `Assets` has one asset `image-<id>`. The stage draws a sprite of 32 by 32 pixels with the selected image.

## 4. A change of the palette

1. Replace the palette in the panel of Snap Palette with `#000000 #555555 #aaaaaa #ffffff`. Click outside the field.

   Result (to check again after the change): the numbers of `snapped` change (the writer got 480, 570, 154, and 663). The terminal shows no new line `generate`. The terminal shows `the task changed ... ended (eachImage: 4 run, 0 from the cache)` for the snap step and for the measure step. The image of the asset and of the sprite changes: the file `/tmp/sprites/game/product/model/assets/image-<id>.png` has new bytes.

## 5. A second Generate

1. Select **Generate** again.

   Result: after about 60 seconds the panel shows `8 candidates`, and each step shows `8 images`. The list setting **all** keeps the 4 earlier images in the list.

2. Look at the terminal.

   Result: for the snap step and the measure step, the line ends with `(eachImage: 4 run, 4 from the cache)`: the 4 earlier images come from the cache. Clean Alpha shows `(eachImage: 8 run, 0 from the cache)` when you restarted the workbench after the first **Generate**, because the cache lives only as long as the task process. Without a restart it shows `4 run, 4 from the cache`. The select step selects from the 8 images.

## 6. A step in the middle

1. In the wish box, type `Remove stray pixels before the measure step: a visible pixel with no visible pixel among its 8 neighbours becomes transparent. Add this as a new step after Snap Palette, and change the targets so that Snap Palette pushes into it and it pushes into Measure Fill.`

   Result: the reply says that it adds the step `RemoveStrays` and changes two targets (`6 changes`). In the terminal, the next run shows the order: the task of the snap step, then of `RemoveStrays`, then of `MeasureFill`.

## 7. A cycle

1. Select the model `Workbench (tools)`, select the entity `RemoveStrays`, and set its field `target` to `SnapPalette`.

   Result: the task of the snap step fails with `The write through the reference "target" enters a cycle: <id> -> <id> -> <id>.`. The panels show `FAILED` and `CYCLE`, and a line `A chain of tasks makes a cycle`. The terminal shows `warning in state.json: Entity <id> has the field "target" of "SnapPalette", which refers to the component ..., and the component references make a cycle`. The tab `Problems` of the page shows one error row, `The task of the workbench script <script> failed: The write through the reference "target" enters a cycle: <id> -> <id> -> <id>.`.

   The `target` of `SelectBest` cannot make this cycle: its list offers only an image component of an asset (its requirement). Use a step that pushes a list.

2. Set the field `target` of `RemoveStrays` to `MeasureFill`.

   Result: the failed status ends, and the chain runs again.

## 8. A rewind and a start

1. Find the numbers of the inputs. The terminal shows `(input <n>, tasks/result)` in the lines of each generation. Write down the number of the first push after `generate` as `<first push>`. Get the last number:

   ```sh
   R=nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs
   node $R --url ws://127.0.0.1:4747/link --once | grep -o '"seq":[0-9]*' | head -1
   ```

   Result: one line, for example `"seq":62`. Write it down as `<last>`. (Use the port of the line `link at` of the terminal in place of `4747` when it differs.)

   Rewind to the first push:

   ```sh
   node $R --url ws://127.0.0.1:4747/link --once --send '{"type":"hub/rewind","payload":{"seq":<first push>}}'
   ```

   Result (to check again after the change): the panels show `4 candidates` and `4 images`. The terminal shows no new line `generate` and no new line `the task ... started`.

2. Rewind to `<last>` in the same way, with `"seq":<last>` in the command.

   Result (to check again after the change): the panels show `8 candidates` and `8 images`. The terminal shows no new line.

3. In terminal 1, press Ctrl+C. Start the workbench again with the same command.

   Result: `wishem: product: 4 component types, 2 entities, 1 asset`. No line `the task`. The panels show `8 images`. **Run** shows the sprite. To check again after the change.

## The background of a sprite

PixelLab gives a transparent background when the request sets `no_background` to `true`. The writer checked 4 results (32 by 32 pixels): each pixel is fully opaque (213 to 663 pixels) or fully transparent (361 to 811 pixels). No pixel is between them. The step that cleans the alpha changed 0 pixels. A step for the background is not necessary. The guide topic `image-filters` has the decision.

## Faults of the test

- The tab `Problems` shows the failed task of step 7, and does not show the warning of the workbench model about the cycle. The terminal shows the warning. The writer did not make an issue: the case is in step 7.
- The writer did not run these cases with the real service: an empty list (each image dropped). The select step fails with `No image to select: the list has no image that is not dropped.` and the target keeps its last image. The automatic tests cover it.

## What the milestone did not build

- A gallery, a pick by the designer, and a rank that the agent suggests.
- Retro Diffusion, and a style that many steps share (#965).
- Cleanup by hand of the pixels of a sprite.
- Tiles, animation, and sprites with more than one direction.
- A step that removes the background of an image.
- A view that shows only part of a long list of images in a step (see #1354).
