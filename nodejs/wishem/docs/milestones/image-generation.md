# Test guide: milestone "Image generation"

This guide is the test plan of the milestone `[WSH] Image generation` (milestone 29, marker issue #954). It lists each new feature. It shows each feature in steps that one person does alone, with the real agent and the real image service PixelLab.

A generator is a workbench component that asks an outside image service for images. The agent builds each generator from a wish. The stage type `Generate` of the image pipeline takes the place of the guide topic `generators`. The milestone has these features:

1. The wish "build me a panel that generates sprites with PixelLab" makes a generator, a select step, and a panel.
2. The secret `pixellab` is in the secret store of the user.
3. **Generate** shows "working", then the image.
4. The first result makes an asset of the product. A sprite on the stage draws it.
5. A change of the prompt shows "out of date". The product shows nothing.
6. A second **Generate** puts the new image in the same asset. The generator keeps both results.
7. A rewind, and a start of the workbench, do not call the service.
8. A push that fails keeps the candidates (decision, see section 8).

## How to read this guide

- A step has a command or an action. After it, the guide gives the result that you see.
- The writer did each step on `main` (commit `bd7619611`) with real processes: the real `claude` agent and the real PixelLab service. The writer did the page actions in a browser that a program controls, and used 2 generations. Each generation costs about $0.01.
- The writer used a temporary folder in place of `/tmp/imagegen`, and ports that the system selects in place of the default ports.
- The audit of the milestone (commit `f8215b3f8`) changed sections 1, 2, and 5 to agree with #1842 (the panel uses the toolkit) and #1843 (Enter saves the prompt), and with the panels of the secrets. The audit checked these steps against the code and the automatic tests. It did not do them again in a browser.
- The text that the agent writes (the labels, the sentences of the reply) changes from run to run. The result lines name the parts that stay the same.
- "Terminal 1" runs the workbench. "Terminal 2" runs the other commands. Run each command of terminal 2 from the root of the repository.

## What you need

- A Linux computer with Node.js 26, pnpm 11, Docker, and a web browser.
- The command `claude` in the `PATH`, logged in. The workbench starts it for each wish.
- A PixelLab API token. The token is in the account settings at `https://pixellab.ai/account`.
- A new checkout of the repository. `/tmp/imagegen` must not exist.

### Install and build

```sh
pnpm install --frozen-lockfile
pnpm build --filter "@thrashplay/wishem-workbench-app^..."
```

Result: the build ends with no failed task.

### The secret store

The token goes into the secret store after the wish, in section 2. The panel `Settings` cannot add a new secret: it only replaces or removes a secret that the store has. When `~/.config/wishem/secrets.json` already has the secret `pixellab`, section 2 only checks it.

### The project

In terminal 2:

```sh
S="$PWD/nodejs/wishem"
mkdir -p /tmp/imagegen/{wb,scripts,views,pviews,product}
cp -r "$S"/sample-product/model/. /tmp/imagegen/product/
cp "$S"/workbench-app/tests/fixtures/task-tools/wb/state.json /tmp/imagegen/wb/
cp "$S"/sample-product/views/react/{Sprite,ClearColor,Count}.{tsx,view.json} /tmp/imagegen/pviews/
```

Result: no output. `/tmp/imagegen/wb` has an empty workbench model. `/tmp/imagegen/product` has the sample product, with the component type `Sprite`. `/tmp/imagegen/pviews` has its views, so the stage can draw a sprite.

In terminal 1, from the root of the repository:

```sh
cd nodejs/wishem/workbench-app
node scripts/start.ts --model /tmp/imagegen/wb --scripts /tmp/imagegen/scripts --views /tmp/imagegen/views \
  --product /tmp/imagegen/product --product-views /tmp/imagegen/pviews
```

Result: the lines `wishem: link at ws://127.0.0.1:4747/link`, `wishem: secret store at <home>/.config/wishem/secrets.json`, and `wishem: workbench at http://127.0.0.1:5173/`. Open that page. Keep the command running to the end of the guide.

## 1. The wish

1. In the wish box at the bottom of the page, type `build me a panel that generates sprites with PixelLab`. Press Enter.

   Result: the box shows the tool calls (`guide`, `query`, and more), then "Wishem is working". After about 2 to 5 minutes, the terminal shows `wishem: agent: wish <id> done, <n> changes`.

2. Look at the folders:

   ```sh
   ls /tmp/imagegen/scripts /tmp/imagegen/views
   ```

   Result: the scripts and views of a generator (`Generator.ts`, `Generator.tsx`) and of a select step (`Latest.ts`). The sidecar of the generator names the secret `pixellab`. The writer got a `Generator` with the fields `prompt`, `width`, `height`, `transparent`, `batch`, `target`, `outputs`, `picked`, and `images`, and a `Latest` that holds the entity of the product.

3. Look at the page.

   Result: the top of the page has the panel `Generator`. It has the field `Prompt`, the field `Batch size` with a number box, **Generate**, the status `IDLE`, a picture area with `no image`, and `0 candidates`. The panel has the layout and the colors of the toolkit. The reply of the agent lists its assumptions.

## 2. The key of the service

1. In the select `Model`, select `Workbench (tools)`. In the list `Entities`, select the entity of the generator. In the inspector, press the name `Generator`.

   Result: the component type panel of `Generator` shows in the place of the product panel. When the store has no secret `pixellab`, its header and its row `Secrets` show the badge `Needs a key`, and the row has the field `Key of pixellab`. Else the row shows `Stored`. Go to step 3.

2. Type the API token in the field `Key of pixellab`, and press `Save key`.

   Result: the row `Secrets` shows `Stored`, and the header has no badge. The page does not show the token.

3. Press `Back to the product panel`. In the select `Model`, select `Game`. In terminal 2, check that no file of the project holds the token:

   ```sh
   grep -rlF "$(node -e "console.log(require(process.env.HOME+'/.config/wishem/secrets.json').secrets.pixellab)")" /tmp/imagegen
   ```

   Result: no output (the command does not print the token).

## 3. Generate

1. In the panel, type `a small red fox, side view` in the prompt field. Select **Generate**.

   Result: the status shows `WORKING` and a line such as `generate · Image 1 of 1`, with **Stop**. After about 10 to 30 seconds the status shows `IDLE`, the panel shows a pixel-art fox, and the text shows `1 candidates`.

2. Look at the terminal.

   Result: the lines `the task generate of <id> started` and `ended`, then `the task changed of <id> started` and `ended` for the select step.

## 4. The asset of the product and the stage

1. In the column `Assets`, look at the list.

   Result: one asset, `image-<id>`, with the thumbnail of the fox. It has `0 uses`.

2. In the wish box, type `put a sprite on the stage that draws the generated fox image`. Press Enter. Wait for `done`.

   Result: the list `Entities` has a new entity `Sprite`. The asset shows `1 use`. (The sample product has the component type `Sprite`, so the wish adds an entity that refers to the asset.)

3. Select **Run** above the stage.

   Result: the stage shows the fox below the blue rectangle of the sample product. The product (the stage and the asset) shows no prompt and no generator.

## 5. A change of the prompt

1. Replace the prompt with `a small blue fox, side view`. Press Enter. The panel saves the prompt on Enter and when the field loses focus.

   Result: the status shows `IDLE` and `OUT OF DATE`. The picture, the asset, and the stage still show the red fox. The terminal shows no new line `generate`.

## 6. Generate again

1. Select **Generate**.

   Result: `WORKING OUT OF DATE`, then `IDLE` with no `OUT OF DATE`. The panel shows the blue fox and `2 candidates` (the red fox and the blue fox). The asset in the column `Assets` and the sprite on the stage show the blue fox. The list `Assets` still has one asset.

2. Check the record:

   ```sh
   node -e "const w=require('/tmp/imagegen/wb/state.json');console.log(w.assets.length, w.assets.map(a=>a.components.length))"
   ```

   Result: `2 [ 2, 2 ]`. Each candidate is an asset of the workbench with an image component and a Generation component.

## 7. A rewind and a start do not call the service

1. Find the numbers of the inputs. The terminal shows `(input <n>, tasks/result)` in the lines of each generation. Write down the number of the first push (`the script Latest ... set bytes ... (input <a>)`). Get the last number:

   ```sh
   node nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs --url ws://127.0.0.1:4747/link --once | grep -o '"seq":[0-9]*' | head -1
   ```

   Result: one line, for example `"seq":62`. Write it down as `<last>`. (Use the port of the line `link at` in place of `4747` when it differs.)

2. Rewind to the first push:

   ```sh
   node nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs --url ws://127.0.0.1:4747/link --once --send '{"type":"hub/rewind","payload":{"seq":<a>}}'
   ```

   Result: the panel shows the red fox and `1 candidates`. The asset shows the red fox. The terminal shows no new line `generate`.

3. Rewind to `<last>` in the same way.

   Result: the blue fox and `2 candidates` return. No new line `generate`.

4. In terminal 1, press Ctrl+C. Start the workbench again with the same command.

   Result: `wishem: product: 4 component types, 2 entities, 1 asset`. No line `generate`. The panel shows the blue fox and `2 candidates`. **Run** shows the blue fox on the stage.

## 8. A push that fails

The decision of the task #957 for a push that fails (question 3 of the brief in #954):

- A generator pushes its list in the input of its result. The select step pushes into the asset of the product in a later input. A refused write of the select step fails the task of the select step, with the reason. The candidates, `outputs`, `picked`, and `images` of the generator are not changed.
- The product asset keeps its last image.
- The select step shows the reason with its own `TaskStatus`. The generator shows `IDLE`.

The writer did not run this case with the real service. The automatic test `src/start.generators.guide.test.ts` of `workbench-app` (step 9) runs a select step that fails, and checks that the product keeps its image.

## What the milestone did not build

- More than one candidate for one generation as a choice, a gallery, and the choice of an earlier result. A batch makes more than one candidate, but each one is pushed through the list.
- Filters, a pipeline, a rank, and cleanup (see #492).
- The removal of old candidates and of old bytes (#902).
- Generators that make entities.
- A second service, Retro Diffusion.
