# Test guide: milestone "Script packages"

This guide is the test plan of the milestone `[WSH] Script packages` (milestone 30, marker issue #967). It lists each new feature. It shows each feature in steps that one person does alone.

The milestone lets a script import an npm package. It has these features:

1. The agent asks to add a package to the game, and the designer selects **Allow**.
2. Undo removes the script and the package.
3. The designer adds a package to the workbench in the panel `Packages`.
4. A script imports only the packages of its side.
5. A hand edit of a `package.json` shows `Needs install`.
6. **Remove** first shows the scripts that import the package.
7. A product build holds the packages of the product.
8. **Deny** refuses a package with an install script.
9. The panel installs all packages again, and a version younger than 24 hours is refused.
10. An earlier project gets the workspace files.

## How to read this guide

- A step has a command or an action. After it, the guide gives the result that you see.
- The writer did each step with real processes, the real `claude` command (model `claude-opus-5-5`), and a local registry. No step publishes a package.
- The writer did each page action in a browser that a program controls. The writer used a temporary folder in place of `/tmp/script-packages`, and ports that the system selects in place of the default ports (`--port 0`, and `--hub-port 0` for the workbench). In section 7, the writer ran the Node.js 24 program by its path.
- The agent writes its own words, script names, and fields. These differ on each run. The guide gives the facts that stay the same.
- "Terminal 1" runs the registry. "Terminal 2" runs the workbench. "Terminal 3" runs the other commands.

## What you need

- A Linux computer with Node.js 26, pnpm 11, and a web browser. Section 7 also needs Node.js 24 (the steps use `nvm`).
- The `claude` command, signed in. Sections 1, 3, 4, and 8 use it, and each of these wishes costs usage of your account.
- A new checkout of the repository.

### Install and build

Run from the root of the repository:

```sh
pnpm install --frozen-lockfile
pnpm build --filter "@thrashplay/wishem..."
```

Result: the build ends with no failed task.

### The package files and the registry

In terminal 1, from the root of the repository:

```sh
npm install --prefix /tmp/script-packages/files --ignore-scripts --no-audit --no-fund simplex-noise@4.0.3 pngjs@7.0.0 @types/pngjs@6.0.5
F=nodejs/wishem/workbench-archive/tests/fixtures/packages
P=/tmp/script-packages/files/node_modules
node nodejs/wishem/workbench-archive/tests/local-registry.ts $P/simplex-noise $P/pngjs $P/@types/pngjs $P/@types/node $P/undici-types $F/with-script $F/fresh
```

Result: `added 5 packages`, then `registry at http://127.0.0.1:<port>/`. Keep the terminal open.

### The project

In terminal 2, from the root of the repository. Put the address of the registry in place of `<registry>`:

```sh
export WISHEM="$PWD/nodejs/wishem/workbench-archive/bin/wishem.js"
export pnpm_config_registry=<registry>
export pnpm_config_store_dir=/tmp/script-packages/store
S="$PWD/nodejs/wishem/sample-product"
cd /tmp/script-packages
node "$WISHEM" new game
cp -r "$S"/model/definitions/. game/product/model/definitions/
cp "$S"/model/state.json game/product/model/state.json
mkdir -p game/product/views/react
cp "$S"/views/react/{ClearColor,Count}.{tsx,view.json} game/product/views/react/
cp "$S"/scripts/Count.{ts,script.json,script.gen.ts} game/product/scripts/
cd game
node "$WISHEM" workbench
```

Result: the last line is `wishem: workbench at http://127.0.0.1:5173/`. Open that page. The panel `Packages` shows `Installed` and `No packages.` for the workbench and for the product.

## 1. The agent adds a package to the game

1. On the page, select **Run**.

   Result: the stage shows a count that goes up and a blue box.

2. In the wish box, type `make the color fill change with smooth noise`, and press Enter.

   Result: after some seconds, the conversation shows `Waiting for you` and `Add simplex-noise to the product?` with the version `4.0.3`, the size `109.0 kB`, `0` dependencies, and the install script `None in the package`.

3. Select **Allow**.

   Result: the wish ends with `Allowed: simplex-noise 4.0.3 (product).` The panel `Packages` shows `simplex-noise` for the product. `game/product/scripts/` has a new script that imports `simplex-noise`. The color of the box changes.

   When `play` runs, it starts again in a new process to load the package. Terminal 2 prints `wishem: construct play started again in the process <pid> to load simplex-noise.` The page stays open, the link address does not change, and the count and the tick go on from their values before the restart. You do not select **Stop** and **Run**. The restart waits while a task runs or a script has a fault. **Step back** goes back at most to the restart.

## 2. Undo removes the script and the package

1. Select **Undo last wish**. If the workbench says that the undo also removes later changes, select **Undo all**.

   Result: the turn shows `Undone`. The panel `Packages` shows `No packages.` for the product. The new script is not in `game/product/scripts/`. The color of the box stops. It keeps the last value until you select **Stop** and **Run**.

When the wish also added a field to the component type `Color`, the product does not pause. The script `Color` waits while its sidecar names the removed field. The terminal can show a line with `the script Color waits for the field fld_... of the prop "..."`. The wait ends when the product loads the code of the undo. The count goes up.

## 3. A package of the workbench

Send the wish of section 1 again, and select **Allow**. Sections 4, 6, and 7 need the package of the game.

1. In the panel `Packages`, type `pngjs` in **Name** and `^7.0.0` in **Range**, set **Side** to `Workbench`, and select **Add package**.

   Result: the panel shows `pngjs` `7.0.0` for the workbench. The conversation shows no request for approval.

2. In the wish box, type `In the workbench itself, add a component type PngProbe with a number field size, and one entity that has it. Its workbench script uses the package pngjs, which I already added to the workbench, to write the number of bytes of a 1 by 1 PNG into size.`

   Result: the agent asks `Add @types/pngjs to the workbench?`, because `pngjs` has no types.

3. Select **Allow**.

   Result: the wish ends. `game/workbench/scripts/PngProbe.ts` imports `pngjs`. Terminal 2 prints `wishem: the script PngProbe set size of c_...`. The reply gives the size, for example `68`, or tells you to look at the field `size`.

   The workbench starts the workbench scripts again to load the new packages. Terminal 2 prints `wishem: the workbench scripts started again in the process <pid> to load <names>.`, where `<names>` holds `pngjs`, and then `wishem: the scripts are loaded again (version <n>): PngProbe`. Before these lines, terminal 2 can print `wishem: the scripts cannot be loaded again: PngProbe.ts: ... Restart the workbench to load pngjs.` You do not restart the workbench.

## 4. A script of the game cannot import a package of the workbench

1. In the wish box, type `Check a game script with checkScript that imports pngjs, for a new component type PngSize with a number field size. Do not add a package. Tell me the exact problem that the check gives.`

   Result: the reply gives the problem `The package "pngjs" belongs to the workbench. A product script imports only the packages of product/package.json.` The agent writes no script. It adds the component type `PngSize` for the check.

## 5. A hand edit of a package file

1. In terminal 3, while the workbench runs:

   ```sh
   sed -i 's/\("simplex-noise": *"\)[^"]*"/\1>=4.0.3 <4.0.4"/' /tmp/script-packages/game/product/package.json
   ```

   Result: the panel `Packages` shows `Needs install` and `A package file changed on the disk.`

2. Select **Install**.

   Result: the panel shows `Installed`, and `simplex-noise` has the range `>=4.0.3 <4.0.4`.

## 6. Remove shows the scripts first

1. In the panel `Packages`, select **Remove** for `simplex-noise`.

   Result: the panel asks `Remove simplex-noise from the product?` It says `These scripts import simplex-noise. They fail to load after Stop and Run, or after a restart of the workbench.` and names the script of the wish that you send at the start of section 3.

2. Select **Cancel**.

   Result: `simplex-noise` stays.

## 7. The product build

1. In terminal 3:

   ```sh
   cd /tmp/script-packages/game
   node <root of the repository>/nodejs/wishem/workbench-archive/bin/wishem.js build --product product/model --product-scripts product/scripts --product-views product/views/react --name game --out build/game
   ```

   Result: the last line is `wishem: archive at .../build/game.tar.gz`.

2. Open the archive in an empty folder, and look for the code of the packages:

   ```sh
   mkdir /tmp/script-packages/player
   tar -xzf build/game.tar.gz -C /tmp/script-packages/player
   cd /tmp/script-packages/player/game
   grep -rl createNoise2D .
   grep -rlE "pngjs|IHDR" . || echo none
   grep -n "simplex-noise" THIRD-PARTY-NOTICES.txt
   ```

   Result: the first search names `construct.mjs`. The second search prints `none`. The notices name `simplex-noise 4.0.3`.

3. Run the build with Node.js 24, with no install:

   ```sh
   nvm exec 24 node run.mjs
   ```

   Result: `wishem: page at http://127.0.0.1:4770/`. Open the page, and select **Start**. The color of the box changes. Press Ctrl+C.

## 8. Deny a package with an install script

1. On the page of the workbench, type `Add the package with-script to the game, so that a script can use it later.`

   Result: the request `Add with-script to the product?` shows the badge `Install script` and `The workbench installs it with no install script, so it can fail.`

2. Select **Deny**.

   Result: the conversation shows `Denied: with-script 1.0.0 (product).` The reply says that the package is not added. `game/product/package.json` does not name `with-script`.

## 9. Reinstall all, and a very new version

1. In the panel `Packages`, select **Reinstall all**.

   Result: the panel shows `Installed` again.

2. Add the package `fresh` with the range `^1.0.0` to the product. The local registry gives `fresh` the publish time of the request.

   Result: the panel shows `Install failed` with `ERR_PNPM_NO_MATURE_MATCHING_VERSION`, and `fresh` has `Not installed`.

3. Select **Remove** for `fresh`, and then **Remove** again.

   Result: after the remove, the panel shows `Installed`.

## 10. An earlier project

1. Stop the workbench with Ctrl+C. In terminal 2, in the folder `game`:

   ```sh
   rm pnpm-workspace.yaml product/package.json workbench/package.json
   echo '{}' > package-lock.json
   node "$WISHEM" workbench
   ```

   Result: the command prints `wishem: the project is a pnpm workspace now: wrote pnpm-workspace.yaml, workbench/package.json, product/package.json` and `wishem: warning: the project has package-lock.json. Wishem installs the packages with pnpm and does not read this file.` The three new files name no package.

2. Stop the workbench with Ctrl+C. Stop the registry in terminal 1.

## What the writer did not do

- The writer did not use the npm registry for an install. The local registry serves the files that `npm install` got from it.
- The writer did section 10 on a new project, not on the project of the earlier sections.
- The writer did section 9 on a new project with only `simplex-noise`.
- The writer did not see the restart lines of section 3 with the real `claude` command. The writer used a program in its place. The program called the tools `addComponentType`, `addEntity`, `addPackage`, and `writeScript`.
- The writer did not see the restart line of section 1 with the real `claude` command. The writer saved a script that imports the fixture package `noise`, and checked the restart with a client of the link.
- The writer did not do the undo of a wish that adds a field. The test `product-construct.undo-field.test.ts` of `construct-manager` covers that undo.

## What the milestone did not build

- Install scripts and native modules.
- A list of packages that need no approval.
- A package manager other than pnpm.
- A player build with no Node.js (#962).
- A command line interface to the tools of the agent (#960).
