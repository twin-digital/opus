# Test guide: Export to exe

The milestone [WSH] Export to exe adds the export of a game as a Windows application. The result is one zip file. The player extracts it and starts `<name>.exe`, with no other installation.

## What was run

The writer of this guide ran the steps on Linux. These steps are **not run**:

- Each step on Windows. The writer had no Windows machine.
- Each click in a browser. The writer had no browser. A program sent the input of `Export to Windows` over the link of the workbench, and fetched the download address.

Each of these steps has the mark **Not run**. Its result comes from the specifications of the milestone.

## What you need

A new checkout of the repository, Node.js 26, pnpm, the `unzip` program, a network connection, and about 1 GB of free disk space. Run each command from the root of the checkout:

```bash
pnpm install
pnpm exec turbo run build --filter "./nodejs/wishem/*"
```

The result: each task ends with no error.

Then make a copy of the trial game. The folder name `my-game` is the name of the game in the export from the page. The command prints the folder of the copy.

```bash
pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy /tmp/m59/my-game
```

## Export from the page

1. Start the workbench. This command keeps running.

   ```bash
   node nodejs/wishem/workbench-archive/dist/launcher/cli.js workbench /tmp/m59/my-game --port 5391 --hub-port 5392
   ```

   The result: after the install of the packages, the terminal shows `wishem: workbench at http://127.0.0.1:5391/`.

2. **Not run.** Open the address in a browser. Press `Run` in the region `Run`. Result: the game shows in the stage.
3. **Not run** as a click. Select `Project`, then `Export to Windows`. Result: the bar shows `Exporting` and the step: `Building the game`, `Getting Electron`, or `Writing the zip`. The stage keeps running. The run over the link showed the three steps in this order.
4. **Not run** as a click. While the export runs, open the menu `Project`. Result: `Export to Windows` is disabled. Over the link, the workbench refused a second export with `An export runs. One export runs at a time.`
5. **Not run** as a click. At the end, a line shows `Exported: build/my-game-windows.zip`. Select `Download`. Result: the browser saves `my-game-windows.zip`, about 162 MB. The download address gave this file.

### A failed export

1. Add this line at the end of `/tmp/m59/my-game/product/scripts/Explosion.ts`, and save:

   ```ts
   throw new Error('broken at load')
   ```

2. **Not run** as a click. Select `Project`, then `Export to Windows`. Result: an alert shows `The export failed.` and this line:

   ```
   wishem: the product scripts are not correct: Explosion.ts: the code file cannot be loaded: broken at load
   ```

   The run over the link gave the same line.

3. Remove the line from the file. Then press Ctrl+C in the terminal of the workbench.

## Export from the terminal

1. Build the game.

   ```bash
   node nodejs/wishem/command/bin/wishem.js build --product /tmp/m59/my-game/product/model --product-scripts /tmp/m59/my-game/product/scripts --product-views /tmp/m59/my-game/product/views/react --name my-game --out /tmp/m59/my-game/build/my-game --replace
   ```

   The result: the output has `wishem: 9 component types, 47 entities, 13 assets`.

2. Export the build.

   ```bash
   node nodejs/wishem/command/bin/wishem.js export --build /tmp/m59/my-game/build/my-game --out /tmp/m59/terminal.zip
   ```

   The result:

   ```
   wishem: getting Electron 45.7.0
   wishem: writing the zip
   wishem: Windows export at /tmp/m59/terminal.zip
   ```

3. Run the same export command again. Result: `wishem: /tmp/m59/terminal.zip exists; use --replace`, and exit code 1.
4. Add `--replace` to the command. Result: the three lines of step 2.
5. Export a folder that is not a build:

   ```bash
   node nodejs/wishem/command/bin/wishem.js export --build /tmp/m59/my-game/product --out /tmp/m59/x.zip
   ```

   The result: `wishem: /tmp/m59/my-game/product is not a product build`.

6. Use a name that Windows cannot use. Build with `--name con`, then export:

   ```bash
   node nodejs/wishem/command/bin/wishem.js build --product /tmp/m59/my-game/product/model --product-scripts /tmp/m59/my-game/product/scripts --product-views /tmp/m59/my-game/product/views/react --name con --out /tmp/m59/con
   node nodejs/wishem/command/bin/wishem.js export --build /tmp/m59/con --out /tmp/m59/con.zip
   ```

   The result: `wishem: the name "con" cannot be a Windows file name: it is a reserved name of Windows`.

## The first download

The export downloads Electron 45.7.0 for Windows one time, about 159 MB, and keeps it in `~/.cache/wishem/electron`. The variable `WISHEM_ELECTRON_CACHE` names a different folder, as an absolute path.

```bash
WISHEM_ELECTRON_CACHE=/tmp/m59/cache node nodejs/wishem/command/bin/wishem.js export --build /tmp/m59/my-game/build/my-game --out /tmp/m59/cached.zip
ls /tmp/m59/cache
```

The result: the export ends with no error, and the folder holds `electron-v45.7.0-win32-x64.zip`. A second export with the same folder uses this file.

## The content of the zip

1. Extract the zip and compare the build in it with your build.

   ```bash
   unzip -q /tmp/m59/terminal.zip -d /tmp/m59/x
   ls /tmp/m59/x/my-game
   diff -r /tmp/m59/my-game/build/my-game /tmp/m59/x/my-game/resources/app/build
   ```

   The result: the folder holds `my-game.exe` and no `electron.exe`. `diff` prints nothing. Thus the game has the same art and scripts as the build.

2. Search for files of the workbench and for secrets.

   ```bash
   unzip -Z1 /tmp/m59/terminal.zip | grep -E 'workbench|\.wishem|secrets\.json|node_modules'
   ```

   The result: no line.

3. Run the build of the zip with the Node.js of your computer. This command keeps running.

   ```bash
   (cd /tmp/m59/x/my-game/resources/app/build && node run.mjs --port 0)
   ```

   The result: the terminal shows `wishem: page at http://127.0.0.1:<port>/`.

4. **Not run** in a browser. Open the address and press `Start`. Result: the game runs. The arrow keys move the player, and Space fires. The address itself answered. Press Ctrl+C to stop.

## Play on Windows

Each step in this section is **not run**. Copy the zip from the page or from the terminal to a Windows 10 or 11 (64-bit) computer with no Node.js.

1. Extract the whole zip. Start `my-game.exe` in the folder `my-game`. Result: Windows SmartScreen can show "Windows protected your PC", because the application has no signature. Select "More info", then "Run anyway".
2. Result: one window with the title `my-game` and no menu bar shows the game.
3. Press `Start`. Play with the arrow keys and Space. Result: the game has the same art and rules as in the workbench.
4. Minimize the window. Start `my-game.exe` again. Result: the first window comes to the front. No second window opens, and no message about a port shows.
5. Close the window. Open the Task Manager. Result: in 10 seconds, no `my-game.exe` process stays.
6. Open the Properties of `my-game.exe`, tab Details. Result: the product name is `my-game`, and the file version is `1.0.0.0`.
7. Open `%APPDATA%\my-game\logs\game.log`. Result: the file holds the output lines of the game. Each start replaces the file.

The [designer guide](../designer-guide.md#export-to-windows) gives the text for a player.

## What the milestone did not build

- Applications for macOS or Linux.
- An installer, one single `.exe` file, a signature, and automatic updates.
- An icon of the game. The `.exe` file keeps the icon of Electron.
- A Windows application of the workbench.
- An export of a game that has only Godot views.
- Sound. A product build has no sound feature.
- A panel in the game to set a secret.
