# Test guide: milestone A6 "Distribution"

This guide is the test plan of the milestone A6. It lists each new feature. It shows each feature in steps that one person does alone.

The milestone A6 delivered a product build that an end user runs, and a workbench archive that a designer installs with npm. It also delivered two prereleases that hold these files. It has these features:

1. Build a product with `wishem build`.
2. Run a product build with `node run.mjs`.
3. Build a product with a Godot pack, and run it in Godot.
4. Write the workbench archive.
5. Install the workbench from the release URL.
6. Make a project with `wishem new`.
7. Start the workbench of a project with `wishem workbench`.
8. Build, run, and remove a product of a project.
9. Run the sample product prerelease.
10. Features for a program: `buildProduct`.

## How to read this guide

- A step has a command or an action. After it, the guide gives the result that you see.
- The writer of this guide did each step on the branch `worktree-a6-guide` (at `main` commit `e656df40`) with real processes. The writer copied the results from the real output.
- The writer cannot start a browser in the container of the work. A script did each step of a page in the pinned Chromium of the package `product-build` (a Playwright image, in Docker). The script opens the page, reads the elements with the role `img` (their `aria-label`) and the text of the page, and prints them. A person does the same actions with the mouse and the keyboard, and sees the same values. The steps below give the text that the script printed.
- The writer used `--port 0` where a port does not matter. The port numbers in the results differ on each run. The writer used the default ports 4770 (product build), 5173 (workbench page), and 4747 (link) for the steps that use them.
- A line that starts with `...` in a result means that the line continues. The guide cuts a long line.
- "Terminal 1" runs a long process. "Terminal 2" runs the other commands.
- Run each command from the root of the repository, unless the guide says other.
- The commands of sections 5 to 8 install files outside the repository. They use a folder `$WORK`. Make it first, and remove it at the end (see "Clean up").

## What you need

- A Linux or macOS computer with Node.js 26 and pnpm 11. The file `.nvmrc` of the repository gives the version of Node.js.
- A new checkout of the repository.
- A network connection, for sections 5 to 9 (npm and the GitHub release downloads).
- A web browser, for the actions on a page.
- Docker, local or remote through `DOCKER_HOST`, for sections 3 and 8 (step 8.6). A person with a web browser does not need Docker for the page steps.

### Install and build

```sh
pnpm install
pnpm build --filter "@thrashplay/wishem*"
```

Result: the build ends with `Tasks:    26 successful, 26 total`. A build with a full cache takes less than 1 second. A build with an empty cache takes longer.

### The work folder

```sh
export WORK=$(mktemp -d "$HOME/wishem-a6-XXXXXX")
mkdir "$WORK/out" "$WORK/run"
```

Result: `$WORK` is an empty folder outside the repository, with the folders `out` and `run`.

## 1. Build a product with `wishem build`

1. Build the sample product:

   ```sh
   pnpm --filter @thrashplay/wishem-workbench exec wishem build \
     --product "$PWD/nodejs/wishem/sample-product/model" \
     --product-scripts "$PWD/nodejs/wishem/sample-product/scripts" \
     --product-views "$PWD/nodejs/wishem/sample-product/views/react" \
     --name sample-product --step-ms 500 --out "$WORK/out/sample-product"
   ```

   Result: exit code 0 and these lines (the paths start at your checkout):

   ```text
   wishem: product /.../nodejs/wishem/sample-product/model
   wishem: product scripts /.../nodejs/wishem/sample-product/scripts
   wishem: views /.../nodejs/wishem/sample-product/views/react
   wishem: 4 component types, 1 entity
   wishem: build at /.../out/sample-product
   wishem: archive at /.../out/sample-product.tar.gz
   ```

   `ls "$WORK/out/sample-product"` shows `NOTICE.txt`, `README.txt`, `THIRD-PARTY-NOTICES.txt`, `construct.mjs`, `model`, `page`, `product.json`, and `run.mjs`.

2. Build again with the same `--out`. Result: the three lines about the inputs, then this line, and exit code 1. The files of step 1 do not change:

   ```text
   wishem: /.../out/sample-product.tar.gz exists. Add --replace to replace an earlier build, or select another --out.
   ```

   When you run this command with `pnpm exec`, pnpm adds its own lines after the error: `undefined`, the folder `nodejs/wishem/workbench:`, and `[ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL] ...`. These lines come from pnpm, not from `wishem`.

3. Look at the notices. Result: `NOTICE.txt` has the line `All rights reserved.`. `THIRD-PARTY-NOTICES.txt` has the entries `react 19.2.8`, `react-dom 19.2.8`, `scheduler 0.27.0`, and `ws 8.21.2`, each with its licence text. The versions can differ when the lock file changes.

## 2. Run a product build

1. Extract the archive outside the repository and run the build, in terminal 1:

   ```sh
   tar -xzf "$WORK/out/sample-product.tar.gz" -C "$WORK/run"
   cd "$WORK/run/sample-product"
   node run.mjs --port 0
   ```

   Result: four lines. The page and the link have the same port:

   ```text
   wishem: product sample-product
   wishem: 4 component types, 1 entity
   wishem: page at http://127.0.0.1:34757/
   wishem: link at ws://127.0.0.1:34757/link
   ```

   `ls "$WORK/run"` shows only `sample-product`. No `node_modules` folder exists on the path.

2. Open the page address in a web browser. Result: a color box (320 by 180) and the text `Count <n>`. The tab title is `Wishem`. The color goes to the next one of four colors at each tick (two times each second), and the count goes up with each tick. The script printed:

   ```text
   sample 1 {"title":"Wishem","imgs":["Color #15803d"],"text":"Count 14"}
   sample 2 {"title":"Wishem","imgs":["Color #a16207"],"text":"Count 15"}
   sample 3 {"title":"Wishem","imgs":["Color #b91c1c"],"text":"Count 17"}
   sample 4 {"title":"Wishem","imgs":["Color #15803d"],"text":"Count 18"}
   ```

   The samples were 0.6 seconds apart. The count goes up by about 1 for each 0.5-second tick.

3. In terminal 2, run `node run.mjs --port <port of step 1>` in `$WORK/run/sample-product`. Result: two lines about the product, then `wishem: port <port> is in use`, and exit code 1. The page of step 2 continues.

4. Press Ctrl+C in terminal 1. Result: exit code 0. The page keeps the last picture (here `Color #b91c1c`, `Count 5`) and adds the text `No link. The page tries again.` The text is under the picture. `pgrep -f run.mjs` shows no process of yours.

5. Edit `$WORK/run/sample-product/model/state.json`: change `#1d4ed8` to `#7c3aed`. In terminal 1, start the build on the same port, with the time stopped:

   ```sh
   node run.mjs --port <port of step 1> --paused
   ```

   Result: this line comes before the page line: `wishem: the time of the product starts paused`. The page of step 2 (no reload, a marker in the page stays) opens the link again and shows `Color #7c3aed` and `Count 0`. The picture does not change 2.5 seconds later. Press Ctrl+C (exit code 0). Put the file back (`#7c3aed` to `#1d4ed8`).

6. Set `state.json` to the text `{`. Run `node run.mjs --port 0`. Result, exit code 1:

   ```text
   wishem: problem in state.json: the text is not valid JSON (line 2)
   wishem: the model is not correct, so the product did not start
   ```

   Put the file back.

7. Run `node run.mjs --godot godot --port 0` in this build. Result: `wishem: this build has no Godot application` and exit code 2.

8. Run `node run.mjs --port abc`. Result: `wishem: the port must be a number from 0 to 65535, not "abc"`, then the usage line `usage: node run.mjs [--port <number>] [--paused] [--godot <path> [-- <godot argument>...]]`, and exit code 2.

9. Read `README.txt` of the build. Result: it starts with `This folder is a product build of Wishem.`, says `Requirement: Node.js 24 or later`, and lists the options and the files of the build.

## 3. Build a product with a Godot pack, and run it in Godot

Docker is necessary.

1. Build the sample product with the Godot views:

   ```sh
   pnpm --filter @thrashplay/wishem-workbench exec wishem build \
     --product "$PWD/nodejs/wishem/sample-product/model" \
     --product-scripts "$PWD/nodejs/wishem/sample-product/scripts" \
     --godot-views "$PWD/nodejs/wishem/renderer-godot/godot/views" \
     --name sample-godot --step-ms 500 --out "$WORK/out/sample-godot"
   ```

   Result: exit code 0. The last lines are:

   ```text
   wishem-godot: image wishem-godot:4.7.2-833918f15432 is ready
   wishem-godot: pack /.../out/sample-godot/godot/product.pck is ready
   wishem: Godot pack at /.../out/sample-godot/godot/product.pck
   wishem: build at /.../out/sample-godot
   wishem: archive at /.../out/sample-godot.tar.gz
   ```

   The build has `godot/product.pck` and no `page/`. The first build on a computer makes the Docker image, so it takes more time (here, 9 seconds with the image in place).

2. Run the build in the Godot image. Use `node`: `pnpm` ends by the signal on Ctrl+C, and the shell shows 130.

   ```sh
   node nodejs/wishem/product-build/scripts/run-in-godot-image.ts "$WORK/out/sample-godot.tar.gz"
   ```

   Result: the lines of the product process, then the lines of Godot, then `wishem-godot: connected (link 1)`, then a `picture` line about two times each second. The colors follow the order of the sample product:

   ```text
   wishem: product sample-godot
   wishem: 4 component types, 1 entity
   wishem: link at ws://127.0.0.1:36461/link
   wishem: Godot runs in the process 36
   Godot Engine v4.7.2.stable.official.ed1daf0bf - https://godotengine.org
   ...
   wishem-godot: connecting to ws://127.0.0.1:36461/link
   wishem-godot: connected (link 1)
   wishem-godot: picture 1 seq 1 color #1d4ed8
   wishem-godot: picture 2 seq 2 color #b91c1c
   wishem-godot: picture 3 seq 3 color #a16207
   wishem-godot: picture 4 seq 4 color #a16207
   wishem-godot: picture 5 seq 5 color #1d4ed8
   ```

   The Godot lines include a V-Sync warning and `libdbus-1.so.3: cannot open shared object file`. These lines are normal in the container. The first picture has `seq 1` (the input `update/start`) and the color of `state.json` (`#1d4ed8`). In one run of two, the third and the fourth picture had the same color (`#a16207`) and the color `#15803d` was missing, in the first 2 seconds. Later pictures had the right order. In the other run, a `picture` line skipped one `seq` (`picture 10 seq 11`).

3. Press Ctrl+C after the line `connected (link 1)`. Result: exit code 0, and `docker ps -a` shows no container of the run. Ctrl+C before that line does nothing: wait for the line.

## 4. Write the workbench archive

Build first (see "Install and build"). The archive writer builds in a temporary folder and changes no file of the checkout.

1. Write the archive:

   ```sh
   mkdir "$WORK/archive"
   node nodejs/wishem/workbench-archive/scripts/write-archive.ts --version 0.1.0 --out "$WORK/archive"
   ```

   Result: `wishem: archive at /.../archive/wishem-workbench-0.1.0.tgz`, exit code 0. The file has about 269 kB. `git status` of the checkout shows no change.

2. Run step 1 again. Result: `wishem: /.../archive/wishem-workbench-0.1.0.tgz exists` and exit code 1.

3. Run the script with `--version x`. Result: `wishem: --version must be a version such as 0.1.0, not "x"` and exit code 2.

4. Run the script without `--version`, with a new `--out` folder:

   ```sh
   mkdir "$WORK/archive-default"
   node nodejs/wishem/workbench-archive/scripts/write-archive.ts --out "$WORK/archive-default"
   ```

   Result: the archive `wishem-workbench-<version>.tgz`, with `<version>` from `package.json` of `@thrashplay/wishem`, so the name is the name of the archive of step 1. The default is the version of the package `@thrashplay/wishem`.

## 5. Install the workbench from the release URL

This section installs the prerelease `wishem-workbench-v0.1.0` from GitHub, as a designer does. It uses `--prefix` so that the install stays in `$WORK`.

1. Install:

   ```sh
   npm install --global --prefix "$WORK/npm" \
     https://github.com/twin-digital/opus/releases/download/wishem-workbench-v0.1.0/wishem-workbench-0.1.0.tgz
   export PATH="$WORK/npm/bin:$PATH"
   ```

   Result: `added 56 packages in 6s` (the time differs).

   The release `wishem-workbench-v0.1.0` comes from before the product scripts: its usage text (step 2) has `--product-code`, and `wishem new` makes `product/behaviors.mjs`. The results of sections 5 to 8 are those of an archive written on this branch (section 4 step 1) and installed with the same command, with the path of the `.tgz` file in place of the URL.

2. Run `wishem` with no argument. Result: four usage lines and exit code 2. A subcommand that does not exist (`wishem bogus`) gives the same lines and exit code 2:

   ```text
   usage: wishem new <folder>
          wishem workbench [<folder>] [--port <number>] [--hub-port <number>]
          wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]
          wishem build --product <folder> --out <folder> [--product-scripts <folder>] [--product-views <folder>] [--godot-views <folder>] [--name <name>] [--step-ms <number>]
   ```

3. Look at the install: `ls "$WORK/npm/lib/node_modules/@thrashplay/wishem"`. Result: `GUIDE.md`, `NOTICE.txt`, `THIRD-PARTY-NOTICES.txt`, `bin`, `dist`, `node_modules`, `package.json`. `package.json` has `"private": true` and `"engines": { "node": ">=26" }`. `GUIDE.md` is the same as `nodejs/wishem/docs/designer-guide.md`.

4. Run `wishem` with a different major version of Node.js: `npx -y node@22 "$WORK/npm/lib/node_modules/@thrashplay/wishem/bin/wishem.js"`. Result: `wishem: the workbench needs Node.js 26 or later. This is Node.js 22.23.5.` and exit code 1.

## 6. Make a project with `wishem new`

Run in a new folder under `$WORK`:

```sh
mkdir "$WORK/games" && cd "$WORK/games"
wishem new my-game
```

1. Result: exit code 0 and two lines:

   ```text
   wishem: project at /.../games/my-game
   wishem: start the workbench with: cd my-game && wishem workbench
   ```

   The folder has `README.txt`, `.gitignore` (the lines `.wishem/` and `build/`), `workbench/model/` (`definitions` and `state.json`), `product/model/definitions/` (empty), `product/model/state.json` (`{ "entities": [] }`), `product/views/react/` (empty), and `product/scripts/` (empty). `README.txt` has the commands with the paths of this project.

2. Run `wishem new my-game` again. Result: `wishem: /.../games/my-game exists and is not empty`, exit code 1, and no file changes.

3. In `$WORK/games`, run `wishem workbench`. Result: `wishem: /.../games is not a Wishem project: workbench/model does not exist. Make one with: wishem new <folder>`, exit code 1, and no process starts.

## 7. Start the workbench of a project

1. Terminal 1:

   ```sh
   cd "$WORK/games/my-game"
   wishem workbench
   ```

   Result:

   ```text
   wishem: model /.../games/my-game/workbench/model
   wishem: product /.../games/my-game/product/model
   wishem: product scripts /.../games/my-game/product/scripts
   wishem: product views /.../games/my-game/product/views/react
   wishem: product: 0 component types, 0 entities
   wishem: link at ws://127.0.0.1:4747/link
   wishem: workbench at http://127.0.0.1:5173/
   ```

2. Open `http://127.0.0.1:5173/`. Result: the tab title is `Wishem workbench`. The app bar has the title button `Wishem.`. The panel ENTITIES says `No entities yet.`. The INSPECTOR says `Select an entity to change it.`. The run area says `PRODUCT NOT RUNNING` and has the buttons Run, Pause, Step, and Step back. The stage says `Not running. Press Run to start the product.` The script printed:

   ```text
   {"title":"Wishem workbench","text":"wishem. ENTITIES No entities yet. INSPECTOR Select an entity to change it. PRODUCT NOT RUNNING Run Pause Step Step back STAGE Not running. Press Run to start the product.", ...}
   ```

3. Select the title button, replace the text with `Ana's game`, and press Enter. Result: the app bar shows `Ana's game.`. `workbench/model/state.json` now has the entity with the field value `Ana's game`.

4. Press Ctrl+C in terminal 1 (exit code 0). Start the workbench again (step 1) and open the page. Result: the app bar shows `Ana's game.`. The title stays after a restart.

5. With the workbench running and the page open, copy the files of the sample product into the project, in terminal 2:

   ```sh
   S="$PWD/nodejs/wishem/sample-product"   # from the root of the repository
   P="$WORK/games/my-game/product"
   cp -r "$S/model/definitions/." "$P/model/definitions/"
   cp "$S/model/state.json" "$P/model/state.json"
   cp "$S"/views/react/ClearColor.tsx "$S"/views/react/ClearColor.view.json \
      "$S"/views/react/Count.tsx "$S"/views/react/Count.view.json "$P/views/react/"
   ```

   Result: after 3 seconds, with no reload and no restart, the panel ENTITIES lists one item `1 Counter, Color` with the short ID `E_99969ED3`. The terminal 1 line `product: 0 component types, 0 entities` does not change (the workbench wrote it at the start).

6. Press Run on the page. Result: the run area says `PRODUCT RUNNING`, the controls change to Stop, Pause, Step, and Step back, and the area shows `TICK <n>` with the time (about `TICK 28 1.40 S`). The stage shows a color box `Color #1d4ed8` and the text `Count 0`. The count and the color do not change, because `product/scripts` has no script. Press Pause. Result: `PRODUCT PAUSED`, the tick and the time stop.

7. Press Ctrl+C in terminal 1. Result: exit code 0.

8. Start with other ports: `wishem workbench my-game --port 5290 --hub-port 4791` (from `$WORK/games`). Result: the lines `link at ws://127.0.0.1:4791/link` and `workbench at http://127.0.0.1:5290/`, and `curl http://127.0.0.1:5290/` gives the page with the title `Wishem workbench`. `SIGTERM` stops the process with exit code 0.

## 8. Build, run, and remove a product of a project

Run in the project `my-game` of section 7, which now has the sample product.

1. In a new project, build with no view. In `$WORK/games`, run `wishem new empty-game`, and then in the folder `empty-game`:

   ```sh
   wishem build --product product/model --product-scripts ./product/scripts \
     --product-views product/views/react --name my-game --out build/my-game
   ```

   Result: the three lines about the inputs, then `wishem: the folder /.../empty-game/product/views/react holds no React view`, exit code 1, and no `build` folder.

2. In `my-game`, run the same command. Result: exit code 0 and these lines:

   ```text
   wishem: product /.../games/my-game/product/model
   wishem: product scripts /.../games/my-game/product/scripts
   wishem: views /.../games/my-game/product/views/react
   wishem: 4 component types, 1 entity
   wishem: build at /.../games/my-game/build/my-game
   wishem: archive at /.../games/my-game/build/my-game.tar.gz
   ```

   `ls build/my-game` shows `NOTICE.txt`, `README.txt`, `THIRD-PARTY-NOTICES.txt`, `construct.mjs`, `model`, `page`, `product.json`, and `run.mjs`.

3. Run the command again. Result: the three lines about the inputs, `wishem: /.../build/my-game.tar.gz exists. Add --replace to replace an earlier build, or select another --out.`, and exit code 1.

4. Extract and run, as a player does (Node.js 24 and no other tool):

   ```sh
   mkdir "$WORK/player" && tar -xzf build/my-game.tar.gz -C "$WORK/player"
   cd "$WORK/player/my-game"
   node run.mjs
   ```

   Result:

   ```text
   wishem: product my-game
   wishem: 4 component types, 1 entity
   wishem: page at http://127.0.0.1:4770/
   wishem: link at ws://127.0.0.1:4770/link
   ```

   Open the page. Result: `Color #1d4ed8` and `Count 0`. The count stays 0 (no script). Press Ctrl+C: exit code 0. `THIRD-PARTY-NOTICES.txt` has `react`, `react-dom`, `scheduler`, and `ws`.

5. Build with Godot (Docker is necessary). In `my-game`:

   ```sh
   mkdir -p product/views/godot
   cp -r "<root of the repository>/nodejs/wishem/renderer-godot/godot/views/." product/views/godot/
   wishem build --product product/model --product-scripts ./product/scripts \
     --godot-views product/views/godot --name my-game-godot --out build/my-game-godot
   ```

   Result: exit code 0. The last lines are the Docker lines, then `wishem: Godot pack at .../build/my-game-godot/godot/product.pck`, `wishem: build at ...`, and `wishem: archive at ...`. `docker ps -a` shows no container of the build afterwards.

6. Remove the workbench:

   ```sh
   npm uninstall --global --prefix "$WORK/npm" @thrashplay/wishem
   ```

   Result: `removed 70 packages`. `command -v wishem` prints nothing.

The installed workbench does not run the Godot application. Use the script of section 3 for it.

## 9. Run the sample product prerelease

This section uses the prerelease `wishem-sample-product-v0.1.0`, as an end user does.

1. Download and extract:

   ```sh
   mkdir "$WORK/release" && cd "$WORK/release"
   curl -sSL -O https://github.com/twin-digital/opus/releases/download/wishem-sample-product-v0.1.0/sample-product.tar.gz
   tar -xzf sample-product.tar.gz
   ```

   Result: the archive has 137319 bytes. `ls sample-product` shows `NOTICE.txt`, `README.txt`, `THIRD-PARTY-NOTICES.txt`, `construct.mjs`, `godot`, `model`, `page`, `product.json`, and `run.mjs`. `product.json` is `{"name":"sample-product","stepMs":500,"page":true,"godot":true}`.

2. Run it, in terminal 1:

   ```sh
   cd sample-product
   node run.mjs
   ```

   Result: the four lines of section 2, with the page at `http://127.0.0.1:4770/`. Open the page. Result: the color and the count change as in section 2 step 2. Press Ctrl+C: exit code 0.

3. Run it in the Godot image (Docker is necessary). From the root of the repository: `node nodejs/wishem/product-build/scripts/run-in-godot-image.ts "$WORK/release/sample-product.tar.gz"`. Result: `connected (link 1)` and the `picture` lines with the four colors in order, as in section 3. Press Ctrl+C: exit code 0, and no container stays.

4. Look at `NOTICE.txt`. Result: it has `All rights reserved.`.

## 10. Features for a program: `buildProduct`

`buildProduct` is the function behind `wishem build`. It rejects with a `BuildError` that has a `reason` and the `lines` for the terminal. This program shows the reason `exists` (run it after section 1 step 1, from the root of the repository, with `WORK` set):

```js
// check.mjs
import { buildProduct, BuildError } from './nodejs/wishem/product-build/dist/index.js'

try {
  await buildProduct({
    product: new URL('./nodejs/wishem/sample-product/model', import.meta.url).pathname,
    name: 'sample-product',
    stepMs: 500,
    out: `${process.env.WORK}/out/sample-product`,
    productViews: new URL('./nodejs/wishem/sample-product/views/react', import.meta.url).pathname,
  })
} catch (error) {
  console.log(error instanceof BuildError, error.reason, error.lines)
}
```

```sh
node check.mjs
```

Result:

```text
true exists [
  'wishem: /.../out/sample-product.tar.gz exists. Add --replace to replace an earlier build, or select another --out.'
]
```

Delete `check.mjs` after the run. The function `writeWorkbenchArchive` of `workbench-archive` is the function behind section 4. Its errors have the reasons `version`, `not-built`, `exists`, and `version-conflict`.

## Clean up

```sh
rm -rf "$HOME"/wishem-a6-*
```

Make sure that no process of the guide runs (`pgrep -f "run.mjs|construct.mjs"`) and that `docker ps -a` shows no container of the guide.

## Observed faults

The writer did each step and found no step that fails to give its result. The writer created no issue of the type `Bug`.

- The change #843 (product scripts) ran the sections 1 to 8 and 10 again on its branch, with real processes, and corrected the results. A script read the live values of the product through the link (the color and the count) in place of a web browser, so the text of the page in section 2 step 2 and in section 7 is not checked in a browser. Section 9 uses a release from before #843 and was not run again.
- `main` at the time of the guide does not have #842 (a sidecar needs a prop map). The views of the sample product in section 7 step 5 and section 8 have no prop map. The steps passed.
- The Godot run of section 3 step 2 showed a repeated color in the first 2 seconds, in one of three runs. The writer did not create an issue, because the guide does not give a time limit for the order of the first pictures, and the later runs show the right order. If you see it often, report it.
- The writer did not run the install command of the designer guide with no `--prefix`. A global install without a prefix changes the global folder of the computer of the writer.

## What the milestone did not build

- A CI workflow that makes a release. The change `550-release-workflow` makes the release in CI now. Before that change, the lead agent made each release by hand with `gh release create`, and no file in `.github/workflows/` made a release.
- A publish to npm. Each Wishem package is private. Each archive has the notice "All rights reserved", and Wishem has no licence.
- A single executable that holds Node.js, an installer, or a signed application. An end user needs Node.js 26 or later.
- A native Godot executable. The Godot application needs a Godot program of version 4.7.2 on the computer of the end user (`--godot <path>`).
- PixiJS views in a product build. A product page uses React views only.
- An input subsystem in Godot (#613). The Godot application only draws.
- An update command for the workbench. A designer runs the install command again with the URL of the new archive.
- Generated prop types for the views of a project (#733). The designer writes the types by hand.
- Authored state for the end user. The product process writes no file.
- A check of the install on Windows. The writer ran the steps on Linux only.
