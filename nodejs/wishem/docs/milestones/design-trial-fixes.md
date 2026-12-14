# Test guide: Design trial fixes

The milestone [WSH] Design trial fixes corrects faults and gaps of the workbench that the asset designer trials found.

## How to read this guide

- A step has a command or an action. After it, the guide gives the result.
- The writer ran the terminal steps on the branch of this guide, with a temporary folder in place of `/tmp/dtf` and with ports that the system selects.
- A step with the mark **Not run** was not done. Its result comes from the specification and the tests, not from a run of the step.
- Most page steps have the mark **Not run: page**. The writer had no permission to run a browser for this guide.

## What you need

A new checkout of the repository, Node.js 26, pnpm 11, and a web browser. `/tmp/dtf` must not exist. Run each command from the root of the checkout:

```sh
pnpm install --frozen-lockfile
pnpm exec turbo run build --filter "./nodejs/wishem/*"
export ROOT=$PWD
export WISHEM="$ROOT/nodejs/wishem/workbench-archive/bin/wishem.js"
export G="$ROOT/nodejs/wishem/docs/milestones"
```

Result: the build ends with no failed task.

## One file for each picture of an asset

Two assets with equal pictures have two asset files (#2276).

1. Make a project, and add two assets with the same picture. The program sends the tool calls that the in-app agent uses. It uses no model. Press Ctrl+C after the line `wishem: the calls are done`.

   ```sh
   node "$WISHEM" new /tmp/dtf/game
   R=/tmp/dtf/game
   node nodejs/wishem/workbench-app/scripts/call-tools.ts --calls "$G/design-trial-fixes/calls.json" \
     --model $R/workbench/model --scripts $R/workbench/scripts \
     --product $R/product/model --product-scripts $R/product/scripts --product-views $R/product/views/react
   ls $R/product/model/assets
   ```

   Result: each call shows `ok`. The folder holds `dot.png` and `dot-2.png`.

## A file that changed before the first open

The workbench takes in an asset file that changed while it did not run, also when it has no copy of the earlier bytes (#2272).

1. Remove the cache of the bytes, change one file, and start the workbench:

   ```sh
   rm -r /tmp/dtf/game/product/model/.wishem
   node "$G/assets/png.mjs" /tmp/dtf/game/product/model/assets/dot.png '#16a34a'
   node "$WISHEM" workbench /tmp/dtf/game
   ```

   Result: the terminal shows `wishem: /tmp/dtf/game/product/model/assets/dot.png changed while no construct ran, so its new bytes are sent`, then `wishem: product: 2 component types, 0 entities, 2 assets`, and the address of the page. `dot-2.png` does not change.

## The pixel view of an asset

The inspector of an asset shows each pixel with numbers for the columns and the rows (#2284). The pixel view shows images up to 64 x 64 pixels.

1. **Not run: page.** With the workbench of the last section, open the address after `workbench at`. In the tab `Game`, select an asset.

   Result: below the header, the picture shows 8 x 8 pixels with the numbers 0 to 7.

2. Stop the workbench with Ctrl+C.

## Tabs for the game, the tools, the packages, and the settings

Each tool of the workbench has its own tab, and the stage stays visible beside the tabs (#2314). This also removes the faults of the earlier strip of views: a small region, a stage with no height, and a floating preview over controls (#2232, #2281, #2282). See [The layout of the page](../designer-guide.md#the-layout-of-the-page).

A test server gives a project with many tools and a scripted agent. It uses no model.

1. Start the server:

   ```sh
   (cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --tool-tabs --port 0)
   ```

   Result: the last lines include `wishem: workbench at <address>`.

2. **Not run: page.** Open the address.

   Result: the left column has the tab `Game`, one tab for each tool (for example `Mirror` and `Resize`), `Packages`, and `Settings`. The button `More` lists the tools that do not fit. The stage is on the right.

3. **Not run: page.** Type in a field of a tool, select the tab `Game`, and select the tool again.

   Result: the text stays.

4. **Not run: page.** Type `make a lens` in the prompt box, and press Enter.

   Result: a tab `Lens` appears, and the page selects it.

5. Stop the server with Ctrl+C.

## A question of the agent is visible

While the agent asks to add a package, the page says that Wishem waits for you (#2233). See [A package that the agent asks for](../designer-guide.md#a-package-that-the-agent-asks-for).

1. Start the test server with the scripted agent for packages:

   ```sh
   (cd nodejs/wishem/workbench-app && node scripts/e2e-server.ts --agent-packages --port 0)
   ```

   Result: the last lines include `wishem: workbench at <address>`.

2. **Not run: page.** Open the address. Type `count with noise` in the prompt box, and press Enter.

   Result: the dock shows `Wishem waits for your answer`. The tab `Wishes` shows `Question waits`, and the title of the browser tab says that a question waits. The signal shows also with the dock folded.

3. **Not run: page.** Select **Allow**.

   Result: the signal goes away, and the conversation shows `Allowed: typed 1.0.0 (product).`

4. Stop the server with Ctrl+C.

## The agent reads the files of the project

The in-app agent can list and read the text files of the project, for example a data file that you name in a wish. It cannot read a secret file, a file that git ignores, or a file outside the project (#2235). See [What the agent can read](../designer-guide.md#what-the-agent-can-read).

1. The tests show the list, the read, and each refusal:

   ```sh
   pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/project-files.test.ts src/tools/project-paths.test.ts
   ```

   Result: each test passes.

2. **Not run: real model.** In an installed workbench, put `slots.json` in the project folder, and ask the agent to read it.

## The agent removes its try files

The agent can remove a script or a view that it wrote only for a try (#2285).

1. ```sh
   pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/remove-code.test.ts src/tools/remove-code.wish.test.ts
   ```

   Result: each test passes.

## The page driver

`wishem-driver wait-reply` returns at once, with exit code 3, when the in-app agent asks a question (#2271). `fill` on a select reports a choice that the page applies (#2283). See the [README of the driver](../../designer-driver/README.md).

1. ```sh
   pnpm --filter @thrashplay/wishem-designer-driver exec vitest run src/page-actions.test.ts
   ```

   Result: each test passes.

2. **Not run: Docker and a real model.** A session with `open`, `wish`, and `wait-reply`.

## Guides of the in-app agent

The guide topics of the agent have new rules. Read each file in `nodejs/wishem/agent/guide/`.

| Change                                                                                               | How to see it                                        |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| A generator keeps the raw image and the price, shows progress, and selects a candidate by ID (#2236) | `generators.md`, for example "The raw image"         |
| Small sprites: a narrow slot, the outline step, and the real size limit (#2237)                      | `pixellab.md`, "A narrow slot"                       |
| The two forms of `image.base64` (#2318)                                                              | `pixellab.md`, search for `image.base64`             |
| The preview of an image in a tool panel (#2320)                                                      | `view-api.md`, search for `Thumbnail`                |
| A choice that must stay goes in a field (#2277)                                                      | `view-api.md`, search for `must stay after a reload` |

The tests of the guides:

```sh
pnpm --filter @thrashplay/wishem-agent exec vitest run src/guide-generators src/guide-small-sprites src/guide-pixellab src/guide-toolkit src/guide-check
```

Result: each test passes. **Not run: a real model or a PixelLab key.** A wish that uses a rule.

## Other fixes

| Fix                                                                                                                                  | How to see it                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| A workbench script can write the hash of an image from `putImage` into a product asset, and a tool result names a held fault (#2234) | `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.held-fault.test.ts src/start.workbench-image.test.ts` |
| A pinned install of the workbench serves its font files (#2194)                                                                      | `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/serve-folders.test.ts`. **Not run: a pinned install.**      |
| The structure test of the page waits for the focus of the type select (#2326)                                                        | Only a change of a test. **Not run: page.**                                                                                     |

## What the milestone did not build

- A list of the earlier versions of one picture, and a restore of one (#2280). The owner cancelled it. The image pipeline replaces it.
- A pixel view for images larger than 64 x 64 pixels.
