# Test guide: milestone "Assets"

This guide is the test plan of the milestone `[WSH] Assets` (milestone 26, marker issue #894). It lists each new feature. It shows each feature in steps that one person does alone.

An asset is binary content, such as a PNG, that the product owns and uses. The milestone has these features:

1. The designer imports a PNG. A new project has the component type `Image` for it.
2. An entity uses the asset. The stage (React) draws it. The PixiJS page draws it only for the component type `Sprite` of the sample product (#1596).
3. A hand edit of the asset file changes the picture.
4. A rewind restores the old picture and the old file.
5. A start of the workbench reads a file that changed while the workbench did not run.
6. The agent makes an image.
7. A construct serves bytes by hash over HTTP.
8. The store inputs change the components of an asset, and refuse unknown bytes.
9. A disabled asset draws nothing.
10. The tools of the agent find the file of an asset, and remove an asset.
11. The construct writes a deleted asset file again.
12. A product build holds the images.

## How to read this guide

- A step has a command or an action. After it, the guide gives the result that you see.
- The writer did each step on `main` (commit `527a5242a`) with real processes. The writer did the page actions in a browser that a program controls. The drop of section 1 was a drop event that the program made.
- The writer used a temporary folder in place of `/tmp/assets`, and ports that the system selects in place of the default ports.
- "Terminal 1" runs the workbench. "Terminal 2" runs the other commands. Run each command of terminal 2 from the root of the repository.

## What you need

- A Linux computer with Node.js 26, pnpm 11, `curl`, and a web browser.
- A new checkout of the repository. `/tmp/assets` must not exist.

### Install and build

```sh
pnpm install --frozen-lockfile
pnpm build --filter "@thrashplay/wishem..." --filter "@thrashplay/wishem-pixi-page..."
```

Result: the build ends with no failed task.

### The project

In terminal 2:

```sh
export WISHEM="$PWD/nodejs/wishem/workbench-archive/bin/wishem.js"
export S="$PWD/nodejs/wishem/sample-product"
export G="$PWD/nodejs/wishem/docs/milestones/assets"
export RAW="$PWD/nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs"
mkdir -p /tmp/assets
node "$WISHEM" new /tmp/assets/game
cp "$S"/model/definitions/ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93.json /tmp/assets/game/product/model/definitions/
cp "$S"/views/react/Sprite.{tsx,view.json} /tmp/assets/game/product/views/react/
node "$G/png.mjs" /tmp/assets/gem.png '#dc2626'
echo text > /tmp/assets/notes.png
```

Result: `wishem: project at /tmp/assets/game` and `wrote /tmp/assets/gem.png`. The two `cp` commands add the component type `Sprite` of the sample product and its React view. `gem.png` is a red square. `notes.png` is not an image.

In terminal 1, from the root of the repository:

```sh
export WISHEM="$PWD/nodejs/wishem/workbench-archive/bin/wishem.js"
cd /tmp/assets/game
node "$WISHEM" workbench
```

Result: the last line is `wishem: workbench at http://127.0.0.1:5173/`. Open that page.

## 1. Import a PNG

1. Drag `/tmp/assets/gem.png` from your file manager, and drop it on the page. As an alternative, select **Import images** and select the file.

   Result: the section `Assets` shows `gem.png Imported`, a red thumbnail, the label `Image`, a short ID, and `0 uses`. The file `/tmp/assets/game/product/model/assets/gem.png` exists.

2. Select **Import images**, and select `/tmp/assets/notes.png`.

   Result: `notes.png The product imports only image/png, image/jpeg, and image/webp files.` The section still has one asset.

## 2. An entity uses the asset

1. In terminal 2:

   ```sh
   node "$G/add-sprite.mjs" /tmp/assets/game/product/model
   ```

   Result: the list `Entities` shows one entity, `Sprite`. The panel has no control that adds an entity or a component. The program edits `state.json` for you.

2. Select the entity. In the row `image`, select the entry that starts with `Image · a_`.

   Result: the asset shows `1 use`.

3. Select **Run**.

   Result: the stage shows a red square.

4. In terminal 2, get the port of the running product, and start the PixiJS page with it. Put the port in place of `<port>`:

   ```sh
   node "$G/play-port.mjs"
   pnpm --filter @thrashplay/wishem-pixi-page start --hub-port <port>
   ```

   Result: `wishem: PixiJS page at http://127.0.0.1:5174/`. Open that page. The PixiJS page draws only the component type `Sprite` of the sample product (#1596), which this project has. It shows a red square at the top left of a black canvas, and `Connected (link 1).` Keep the command running to the end of section 4. Use a third terminal for the next commands, and set `G` and `RAW` in it again.

## 3. Edit the file

1. Get the position of the record of the workbench, and write it down. Section 4 uses it:

   ```sh
   node "$RAW" --once | grep welcome | grep -o '"seq":[0-9]*' | head -1
   ```

   Result: one line, for example `"seq":7`.

2. Save a different image over the asset file. An image editor does the same:

   ```sh
   node "$G/png.mjs" /tmp/assets/game/product/model/assets/gem.png '#16a34a'
   ```

   Result: the thumbnail, the stage, and the PixiJS page show a green square. No page loads again.

## 4. Restore the old picture

**Known fault (#1591).** The workbench has no control for this step. `Undo last wish` is disabled, because no wish made a change. A rewind through the link does the step.

1. Put the number of section 3 in place of `<seq>`:

   ```sh
   node "$RAW" --once --send '{"type":"hub/rewind","payload":{"seq":<seq>}}'
   ```

   Result: a line with `"result":{"ok":true`. The thumbnail, the stage, and the PixiJS page show a red square. The file `gem.png` has the red content again. Terminal 1 says `wishem: product: the rewind replaced hand edits of assets/gem.png.` and names the folder that keeps the green file.

2. Stop the PixiJS page with Ctrl+C. Select **Stop** on the page of the workbench.

## 5. A change while the workbench does not run

1. Stop the workbench with Ctrl+C in terminal 1. Then, in terminal 2:

   ```sh
   node "$G/png.mjs" /tmp/assets/game/product/model/assets/gem.png '#2563eb'
   ```

2. In terminal 1, run `node "$WISHEM" workbench` again.

   Result: terminal 1 says `wishem: /tmp/assets/game/product/model/assets/gem.png changed while no construct ran, so its new bytes are sent`. The thumbnail is a blue square.

## 6. The agent makes an image

The wish box needs the `claude` command. The writer did not use it. The program `call-tools.ts` sends the tool calls that the agent uses, from the file `assets/ring-calls.json`.

1. Stop the workbench with Ctrl+C in terminal 1. In terminal 2:

   ```sh
   node "$WISHEM" new /tmp/assets/ring
   cp "$S"/model/definitions/ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93.json /tmp/assets/ring/product/model/definitions/
   cp "$S"/views/react/Sprite.{tsx,view.json} /tmp/assets/ring/product/views/react/
   R=/tmp/assets/ring
   node nodejs/wishem/workbench-app/scripts/call-tools.ts --calls "$G/ring-calls.json" \
     --model $R/workbench/model --scripts $R/workbench/scripts \
     --product $R/product/model --product-scripts $R/product/scripts --product-views $R/product/views/react
   ```

   Result: `wishem: call 1 putImage: ok`, `call 2 addAsset: ok`, `call 3 addEntity: ok`, and `wishem: the calls are done`.

2. Open `http://127.0.0.1:5173/` and select **Run**.

   Result: the section `Assets` shows an iron ring with `1 use`, and the stage draws the ring. The file `/tmp/assets/ring/product/model/assets/iron-ring.png` exists.

3. Optional, not done by the writer. This project has the copied component type `Sprite` and its React view. Thus this step does not show that the agent makes a sprite in a new project with no copy. Type `make me an iron ring sprite` in the wish box, and press Enter. This uses your `claude` account.

   Expected: the agent adds an asset, and the product shows a ring.

4. Stop the program with Ctrl+C.

## 7. Bytes by hash

1. In terminal 1, run `node "$WISHEM" workbench` in `/tmp/assets/game` again. In terminal 2:

   ```sh
   H=sha256-$(sha256sum /tmp/assets/game/product/model/assets/gem.png | cut -d' ' -f1)
   curl -s -D - -o /dev/null http://127.0.0.1:5173/bytes/$H
   ```

   Result: `HTTP/1.1 200 OK`, `content-type: image/png`, and `cache-control: public, max-age=31536000, immutable`.

2. ```sh
   curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5173/bytes/sha256-$(printf '0%.0s' {1..64})
   ```

   Result: `404`.

The port of the Godot renderer has the function `bytes_url` (`nodejs/wishem/renderer-godot/godot/wishem/remote_port.gd`). Its demonstration is in the milestone `[WSH] Assets (Godot)` (#899).

## 8. The store inputs of an asset

Only a program uses these inputs. The tools of the agent send them.

1. Add a second component to the asset:

   ```sh
   A=$(node -p "require('/tmp/assets/game/product/model/state.json').assets[0].id")
   node "$RAW" --once --send "{\"type\":\"product/add-component\",\"payload\":{\"asset\":\"$A\",\"component\":{\"id\":\"c_0a55e750-0000-4000-8000-000000000003\",\"type\":\"ct_2835dcbe-2648-4881-90d5-75a8893d41c2\",\"enabled\":true,\"fields\":{}}}}"
   ```

   Result: `"ok":true`. The asset shows `Image, Image`.

2. Remove it:

   ```sh
   node "$RAW" --once --send '{"type":"product/remove-component","payload":{"component":"c_0a55e750-0000-4000-8000-000000000003"}}'
   ```

   Result: `"ok":true`. The asset shows `Image`.

3. Send an asset that names bytes that do not exist:

   ```sh
   Z=sha256-$(printf '0%.0s' {1..64})
   node "$RAW" --once --send "{\"type\":\"product/add-asset\",\"payload\":{\"asset\":{\"id\":\"a_0a55e750-0000-4000-8000-000000000004\",\"enabled\":true,\"components\":[{\"id\":\"c_0a55e750-0000-4000-8000-000000000005\",\"type\":\"ct_2835dcbe-2648-4881-90d5-75a8893d41c2\",\"enabled\":true,\"fields\":{\"fld_88820135-b958-4773-8066-73a2691fafa5\":\"$Z\"}}]}}}"
   ```

   Result: `"ok":false`, and the message ends with `the byte index "product-bytes" has no bytes with that hash`.

4. Add a component type with a text field, and a component of that type to the asset. Then remove the field:

   ```sh
   A=$(node -p "require('/tmp/assets/game/product/model/state.json').assets[0].id")
   T=ct_0a55e750-0000-4000-8000-000000000006
   F=fld_0a55e750-0000-4000-8000-000000000007
   node "$RAW" --once --send "{\"type\":\"product/add-component-type\",\"payload\":{\"componentType\":{\"id\":\"$T\",\"label\":\"Note\",\"fields\":[{\"id\":\"$F\",\"label\":\"text\",\"type\":\"string\"}]}}}"
   node "$RAW" --once --send "{\"type\":\"product/add-component\",\"payload\":{\"asset\":\"$A\",\"component\":{\"id\":\"c_0a55e750-0000-4000-8000-000000000008\",\"type\":\"$T\",\"enabled\":true,\"fields\":{\"$F\":\"hello\"}}}}"
   node "$RAW" --once --send "{\"type\":\"product/remove-field\",\"payload\":{\"componentType\":\"$T\",\"field\":\"$F\"}}"
   grep -c hello /tmp/assets/game/product/model/state.json
   ```

   Result: each input gives `"ok":true`. The last command gives `0`, because the component of the asset has no value for the removed field.

5. Remove the component type, then the component, then the component type again:

   ```sh
   node "$RAW" --once --send '{"type":"product/remove-component-type","payload":{"componentType":"ct_0a55e750-0000-4000-8000-000000000006"}}'
   node "$RAW" --once --send '{"type":"product/remove-component","payload":{"component":"c_0a55e750-0000-4000-8000-000000000008"}}'
   node "$RAW" --once --send '{"type":"product/remove-component-type","payload":{"componentType":"ct_0a55e750-0000-4000-8000-000000000006"}}'
   ```

   Result: the first input gives `"ok":false`, and the message says that the component type `Note` cannot be removed. The other two inputs give `"ok":true`.

## 9. A disabled asset

1. On the page of the workbench, select **Run**.

   Result: the stage shows a blue square.

2. Disable the asset:

   ```sh
   A=$(node -p "require('/tmp/assets/game/product/model/state.json').assets[0].id")
   node "$RAW" --once --send "{\"type\":\"product/set-asset-enabled\",\"payload\":{\"asset\":\"$A\",\"enabled\":false}}"
   ```

   Result: `"ok":true`. The stage draws nothing. The entity stays in the list `Entities`.

3. Enable it again:

   ```sh
   node "$RAW" --once --send "{\"type\":\"product/set-asset-enabled\",\"payload\":{\"asset\":\"$A\",\"enabled\":true}}"
   ```

   Result: the stage shows the blue square again. Select **Stop**.

## 10. The tools of the agent find and remove an asset

1. Stop the workbench with Ctrl+C in terminal 1. In terminal 2:

   ```sh
   R=/tmp/assets/game
   node nodejs/wishem/workbench-app/scripts/call-tools.ts --calls "$G/spare-calls.json" \
     --model $R/workbench/model --scripts $R/workbench/scripts \
     --product $R/product/model --product-scripts $R/product/scripts --product-views $R/product/views/react
   ```

   Result: the program adds a second asset, reads the model, removes that asset, and reads the model again. Each call is `ok`. The line of `call 3 query` has `"file":"assets/gem.png"` and `"file":"assets/spare.png"`. The line of `call 5 query` has only `"file":"assets/gem.png"`. The last line is `wishem: the calls are done`.

2. Stop the program with Ctrl+C.

## 11. A deleted asset file

1. In terminal 1, run `node "$WISHEM" workbench` in `/tmp/assets/game` again. In terminal 2, delete the asset file, wait some seconds, and look for it:

   ```sh
   rm /tmp/assets/game/product/model/assets/gem.png
   sleep 3
   sha256sum /tmp/assets/game/product/model/assets/gem.png
   ls /tmp/assets/game/product/model/.wishem/blobs
   ```

   Result: the file `gem.png` exists again. The folder `.wishem/blobs` has a file with the name `sha256-` and the same digits that `sha256sum` gives. The construct writes the asset file from that folder.

## 12. The product build

1. Stop the workbench with Ctrl+C in terminal 1. In terminal 2:

   ```sh
   (cd /tmp/assets/game && node "$WISHEM" build --product product/model --product-scripts product/scripts --product-views product/views/react --name game --out build/game)
   mkdir /tmp/assets/player
   tar -xzf /tmp/assets/game/build/game.tar.gz -C /tmp/assets/player
   cd /tmp/assets/player/game
   node run.mjs
   ```

   Result: the build says `wishem: 2 component types, 1 entity, 1 asset`, and `run.mjs` says `wishem: page at http://127.0.0.1:4770/`.

2. Open that page, and select **Start**.

   Result: the page shows a blue square. Stop the program with Ctrl+C.

## What the milestone did not build

- An image in the Godot renderer. The marker issue names it. It is in the milestone `[WSH] Assets (Godot)` (#899).
- The `pixi` views of a product in the PixiJS page. The page draws its own views and the `Sprite` view of the sample product (#1596).
- A control in the panel that adds an entity or a component (#713). Use a wish or edit `state.json`.
- A starter component type or view for a sprite in a new project. A wish adds them, or copy them from the sample product.
- A rename or a removal of an asset in the panel.
- The import of a file that is not a PNG. Audio, fonts, sprite sheets, and animation in a renderer.
- The removal of old versions of bytes from `.wishem/blobs/` (#902).
- The recipe of a generated image. See the Static sprite pipeline (#492).
