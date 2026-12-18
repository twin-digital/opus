# Wishem workbench: guide for the designer

This guide shows how to install the Wishem workbench, the path from a first wish to a played game, how to make a project and start the workbench, how to build your product, how to run a build, how to get a new version, and how to remove it.

## What you need

- Node.js 26 or later, with npm. The `wishem` command stops with a message on an earlier version of Node.js.
- A network connection for the install. npm gets the third-party packages from the npm registry.
- Docker, only for a build with a Godot view.
- The Claude command (Claude Code), only for a wish to the agent. Install it, and log in with `claude auth login`. The workbench runs `claude` from the path. A wish gives a problem when the command is not there.

You do not need a checkout of the repository or pnpm.

## Install

Run this command:

```bash
npm install --global https://github.com/twin-digital/opus/releases/download/%40thrashplay%2Fwishem%400.2.0/wishem-workbench-0.2.0.tgz
```

npm installs the workbench and the `wishem` command. Run `wishem` with no argument to see the usage lines.

If npm stops with `EACCES`, the global folder of npm is not writable. Use one of these two methods:

- Install Node.js with a version manager, or with the installer of Node.js for Windows or macOS. The global folder is then writable and the command needs no `sudo`.
- Add `--prefix <folder>` to the command. Add `<folder>/bin` to your path.

## From a wish to a played game

This is the path of a first game. Each step has its own section.

1. Make a project: `wishem new my-game` (see "Make a project").
2. Start the workbench: `cd my-game && wishem workbench`. Open the address after `workbench at` in a web browser (see "Start the workbench").
3. Make a wish: type it in the prompt box of the region `Wishes` and press Enter (see "Make a wish"). A wish needs the Claude command (see "What the agent needs"). Ask for a game that has a view.
4. Press `Run` in the region `Run`. The stage shows the game. When the game has no React view, the stage says so and has the button `Go to New view of <type>`. The button opens the tab `Code` of the type, where `New view` is.
5. Play in the stage. If an input does nothing, see "A click in the stage does nothing". Change the game with more wishes.
6. Build the game: select `Build` in the menu `Project` of the app bar, or run `wishem build` with `--out build/my-game` (see "Build your product"). When the game has no React view, the build stops with `wishem: the folder <path> holds no React view`.
7. Run the build (see "Run a build"). To give the game to a player, give the archive `build/my-game.tar.gz`.

The commands, in order. The command `wishem workbench` keeps running:

```bash
wishem new my-game
cd my-game
wishem workbench
```

In a second terminal, in the project folder:

```bash
wishem build --product product/model --product-scripts ./product/scripts \
  --product-views product/views/react --name my-game --out build/my-game
cd build/my-game
node run.mjs
```

The section "Run a build" tells how a built game starts.

Three limits can stop you on this path.

- A wish that ends as `Stopped` with the line `No change was made.` changed nothing, so there is nothing to undo. Send the wish again, or send a changed wish.
- A second build to the same `--out` stops. Add `--replace`, or select another `--out` (see "Build again").
- The stage takes only input that a view sends with `wishem.send` or `wishem.stopTask()`. The message `The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.` shows below the stage for each other input (see "A click in the stage does nothing").

## Make a project

Run this command in the folder where you keep your games:

```bash
wishem new my-game
```

```
wishem: project at /home/ana/games/my-game
wishem: start the workbench with: cd my-game && wishem workbench
```

The command makes the folder `my-game`. If the folder exists and is not empty, the command prints `wishem: <path> exists and is not empty`, changes no file, and ends with exit code 1. An empty folder is replaced.

The project has this layout:

```
my-game/
  README.txt                  the next commands, with the paths of this project
  PROJECT-GUIDE.md            the steps of a first game and the format of each file
  .gitignore                  .wishem/, build/, and node_modules/
  pnpm-workspace.yaml         the pnpm workspace of the project
  workbench/package.json      the packages of the workbench scripts (none)
  workbench/model/            a copy of the model of the workbench
  workbench/scripts/          a copy of the scripts of the workbench (AppBar)
  workbench/views/react/      the workbench views of your project (empty)
  product/package.json        the packages of your product scripts (none)
  product/model/definitions/  the component types of your product (Image, Position)
  product/model/state.json    the entities of your product (none)
  product/model/bytes/        files of entity values and image lists (not in a new project)
  product/views/react/        the React views of your product (empty)
  product/scripts/            the scripts of your product (empty)
  product/tests/              the kept play-tests of your product (empty)
```

Read `PROJECT-GUIDE.md` of the project for the steps of a first game and the format of each file.

The type `Position` has the number fields `x` and `y`. A component of this type places its entity in a React view at the point (`x`, `y`), in pixels from the top left corner of the view.

A project from an earlier version has no type `Position`. Do not ask the agent to make it: the type needs a fixed ID. Copy this text to the file `product/model/definitions/ct_5994c154-8574-4b2e-a8ce-732c5d4c3159.json`:

```json
{
  "id": "ct_5994c154-8574-4b2e-a8ce-732c5d4c3159",
  "label": "Position",
  "fields": [
    { "id": "fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88", "label": "x", "type": "number" },
    { "id": "fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5", "label": "y", "type": "number" }
  ]
}
```

The command runs no package manager, and a new project has no `node_modules/` and no `pnpm-lock.yaml`. The project is a pnpm workspace with the two packages `workbench` and `product` (see "Packages"). The workbench writes the title and the other settings of the workbench to `workbench/model/`. It writes `.wishem/`: the cache of the bytes in `.wishem/blobs/`, and the files that an undo replaces in `.wishem/replaced/` (see "Undo").

The workbench also writes `bytes/` in a model folder, in `workbench/model/` or `product/model/`. It holds one file for each image of a list of images and for each `bytes` value of an entity, with the name `<hash><extension>`, and the file `.gitattributes`. Do not edit these files. Git does not hold `.wishem/`, so commit `bytes/`: a copy of your project from git needs it. If your project has such values and no `bytes/`, start the workbench one time where its `.wishem/` is, and then commit `bytes/`.

### Make a new ID

A file that you write by hand needs an ID that no other file has. Run this command with the kind of the thing:

```bash
wishem id entity
```

```
e_6f1c2b9a-4d3e-4f7a-9b8c-2e1d0a9f8b7c
```

The kind is `entity`, `component`, `component-type`, `field`, or `asset`. The command prints one ID and reads and writes no file. Each run prints a different ID. A kind that the command does not know, no kind, or more than one kind gives the line `wishem: the kind of an ID is one of entity, component, component-type, field, asset`, the usage lines, and exit code 2.

## Start the workbench

Go into the project and run this command:

```bash
cd my-game
wishem workbench
```

```
wishem: install the packages with pnpm 11.25.0
wishem: the packages are installed
wishem: model /home/ana/games/my-game/workbench/model
wishem: scripts /home/ana/games/my-game/workbench/scripts
wishem: workbench views /home/ana/games/my-game/workbench/views/react
wishem: product /home/ana/games/my-game/product/model
wishem: product scripts /home/ana/games/my-game/product/scripts
wishem: product views /home/ana/games/my-game/product/views/react
wishem: product tests /home/ana/games/my-game/product/tests
wishem: workbench scripts run in the process 4242
wishem: product: 2 component types, 0 entities
wishem: link at ws://127.0.0.1:4747/link
wishem: tool server at http://127.0.0.1:43111/mcp
wishem: workbench at http://127.0.0.1:5173/
```

The first two lines are the install of the packages of the project (see "Packages"). Open the address after `workbench at` in a web browser. Press Ctrl+C to stop the workbench.

Use `--port <number>` and `--hub-port <number>` to select other ports (default 5173 and 4747). You can give the folder of the project: `wishem workbench my-game`. In a folder that is not a project, the command prints a line like this, starts no process, and ends with exit code 1:

```
wishem: /home/ana/games is not a Wishem project: workbench/model does not exist. Make one with: wishem new <folder>
```

## The panels of the workbench

The agent writes the panels of the workbench as views in `workbench/views/react/` of your project. The page draws these views together with the built-in views of the installed workbench. Each tool of the workbench has its own tab. The app bar is in one line above the main area, with no tab. A view for the component type of `AppBar` replaces the built-in app bar. A rewind restores these views. `wishem workbench` makes the folder when a project of an earlier version has none. The installed workbench gets no write.

## The layout of the page

The app bar is above the main area. The left column has tabs, and the run area is beside it. In a window that is narrower than 1200 pixels, the run area is above the tabs.

- The tab `Game` holds the product panel and the component type panel.
- Each tool of the workbench has one tab. A new tool selects its tab.
- Each open image asset has a tab, after the tabs of the tools (see "The image tab").
- The tab `Packages` holds the panel `Packages`, and the tab `Settings` holds the panel `Settings`.
- When the tabs do not fit, the button `More` lists the other tools.

A change of tab keeps what you selected and what you typed in each tab.

The page has these handles and buttons. The workbench keeps each setting and the selected tab in your browser (the key `wishem.workbench.layout`), so a reload keeps the layout.

- `Fold dock` folds the dock to one line with the tabs `Wishes` and `Problems`. The panels stay mounted, so the text of the prompt box stays. `Open dock` or a click on a tab opens the dock again.
- `Dock height` is the handle above the dock. Drag it, or press the arrow keys (16 pixels, 64 with Shift), Home, or End. Enter or a double click removes the set height.
- `Panel width` is the handle between the left column and the run area. It works in the same way. It shows only in a window that is at least 1200 pixels wide.
- `Larger stage` hides the left column, so that the run area takes the width of the main area. Press it again to show the column. It shows only in a window that is at least 1200 pixels wide.

## What the agent checks

The tool server checks the code of a script or of a view for the agent before the agent says that the code is correct. The check writes no file and runs no code of your product. You have nothing to set up and nothing to do for it.

## What the agent needs

The agent of a wish is the Claude command (`claude -p`). The workbench starts it for each wish, in a new empty folder, with no built-in tool. The agent can call only the tools of the workbench. The Claude command sends your wish and the project content that the tools read to Anthropic over HTTPS.

A wish gives one of these problems in its entry. The changes that the wish made before the problem stay. One undo removes them.

- Not installed: `The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.`
- Not logged in: `The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.`
- Usage limit: `The Claude command reached a usage limit. Send the wish again after the limit resets at <time>.` When the command gives no time, the text is `The Claude command reached a usage limit. Send the wish again when the limit resets.` When no credits are left, the text is `The Claude command has no credits left. Add credits, and send the wish again.`

The isolation of the agent has limits. The options `--restricted` and `--disable-slash-commands` stop the settings files of the user, of a project, and of a local source, and stop skills and commands. No option of the Claude command stops these, so they can still load: the `CLAUDE.md` and rules files of your home folder, the automatic memory, the managed settings, and the plugins. A process that the agent starts in its own session leaves the process group, and a stop of the workbench does not reach it. The agent has no built-in tool, so it starts no such process itself.

## What the agent can read

The agent reads each text file of your project that git does not ignore. It reads a file that you name in a wish, for example a data file. It also reads a file that you edit by hand. The agent only reads. It writes no file of the project with these tools.

The Claude command sends the text that the agent reads to Anthropic over HTTPS.

The agent does not read these files:

- a file that git ignores
- a file with a secret name, for example `.env` or a key file
- the secret store file
- a file outside the project folder, and a link that leads out of it

To keep a file from the agent, do one of these:

- Add the file to `.gitignore`.
- Give the file a secret name.
- Keep the value in the secret store.

## What you see

The app bar shows the title `Wishem` and the button `Reset title`. Select the title to change it. The new title stays after you stop and start the workbench. Press `Reset title` to set the title to `Wishem` again. The product panel lists the entities of your product, each with its name and a short ID. A new project has none. To name your entities and assets, give a component type a field of the type `string` with the label `Name`, and set its value. An entity with no name shows the labels of its components. The run area has the run controls. The stage shows the views of your product.

## Change the entities of your product

You can change the structure of your product in the product panel. The change also applies while the product runs. One undo of the workbench restores the structure.

### Create an entity

Press `Create entity` at the end of the list header. The new entity has no component. Its name is `No components`. The panel selects it and puts the focus on the select `Component type`.

### Use the menu and the keys of the entity list

Right-click a row of the entity list, or focus a row and press Shift+F10 or the menu key. The panel selects the entity and opens the menu `Actions of <name> <short ID>`. The menu has three items:

- `Duplicate` (Ctrl+D) makes a copy of the entity with its components and values. The panel selects the copy. A link between components of the entity names the components of the copy.
- `Remove` (Delete) removes the entity, with the check of "Remove a component or an entity".
- `Add component` selects the entity and puts the focus on the select `Component type`.

Press Escape to close the menu. The focus returns to the row. With the focus on a row, press ArrowDown and ArrowUp to select the next and the previous row, and Home and End to select the first and the last row. The selection does not wrap. Press Delete to remove the entity, and Ctrl+D to duplicate it. These keys act only when the focus is on a row. In a text box, Delete keeps its normal action. When the page has no input port, the menu does not open, and Delete and Ctrl+D do nothing.

### Add a component

1. Select an entity.
2. Select a type in the select `Component type` at the end of the inspector.
3. Press `Add component`.

The inspector shows a new group with a row for each field. A field has `no value` until you set it. You can add a second component of the same type.

### Remove a component or an entity

Press `Remove` in the group of a component, or press `Remove entity` in the heading line of the inspector.

- When the component or the entity has no field value, the workbench removes it at once.
- When it has field values, the panel shows a check: `Remove the component <name> · <short ID>?` and `It loses <n> values.` Press `Remove` to remove it. Press `Cancel` or Escape to keep it.
- When a field of a `component` type names a component that you remove, the check lists the field. After the removal, that field shows as not valid. Select a different component for it.

### An entity that a field names

You cannot remove an entity while a field of a different entity names it. The check shows `These fields name the entity. Clear each one first:` and a button for each field. It has `Cancel` only. Press a button to select the owner of the field. Press `Clear` of the field, then press `Remove entity` again.

## Make a wish

The tab `Wishes` is the first tab of the dock at the bottom of the page. Its panel has the header with `Undo last wish`, the conversation, and the prompt box.

Type a wish in the prompt box. Press Enter to send it. Press Shift+Enter to make a new line. A wish can ask for a change to your game or to the workbench.

While the agent works, the prompt box is locked and shows `Stop`. The turn shows the name of each tool that the agent calls. Press `Stop` to end the wish. The changes that the wish made stay. The turn shows `Stopped` and the line `<n> change stays. Undo removes it.` One undo removes them. When the agent made no change before the stop, the line is `No change was made.` There is then nothing to undo: send the wish again, or send a changed wish.

When the wish ends, the turn shows the reply of the agent. The reply has these parts:

- The text of the answer.
- One tag for each change. The tag `game` is a change to your product. The tag `workbench` is a change to the workbench.
- The assumptions: each value or meaning that the agent chose without asking you. The reply lists them under `Assumptions`.

When the wish made a change and the agent did not tag it, the turn shows the line `The agent did not tag its changes.`

Each wish carries the last 6 wishes of the conversation with their replies. It also carries the entity that you select in the product panel. The agent uses them to know what you mean. The conversation lasts for the run. When you stop the workbench, the conversation goes.

Press `Undo last wish` to remove the changes of the last wish that has changes and is not undone. The turn then shows `Undone`. When a later change that the wish did not make would also go, for example a hand edit of a script, the dock shows the undo check. The undo check lists each later change. Press `Cancel` to keep all changes. Press `Undo all` to remove the later changes with the wish. Wishem keeps a copy of each code file that the undo replaces (see "Undo").

The bar `Changes` is below the app bar line and above the tabs. It has the buttons `Undo` and `Redo`. Each button names its step, for example `Undo: set x` and `Redo: add Hero`. One step is one action of a person: a saved field, an added or removed thing, a saved code file, or an action of the page that makes several changes, for example `Collect garbage`. A wish is one step too, and its button reads `Undo: wish "<text>"`. Press `Undo` to remove the last step, and press `Redo` to do the next step again. A new change drops the steps that you undid, so `Redo` is then disabled.

The line next to the buttons shows a reason, a limit, or a result. A button is disabled with the line `A wish runs.` while a wish runs, and with `Not connected.` while the page has no link. With no step to undo, `Undo` is disabled and the line gives the limit: `Undo stops at the start of the run.`, `Undo stops at a change of the packages.`, `Undo stops at the result of a script or a task.`, `Undo stops at a wish.`, `The record no longer holds the change before.`, or `A change is in progress.` A done press shows `Undone: <step>.` or `Redone: <step>.` A refusal shows `Not undone.` or `Not redone.` and the problem, for example `The last change is not the same now.`

The keys: Ctrl+Z presses `Undo`, and Ctrl+Shift+Z and Ctrl+Y press `Redo`. A key acts when the focus is not in a text box, a select, the code editor, or a dialog. In those places the key keeps its own undo of the text. A key does nothing while its button is disabled or busy.

## A problem in a model file

A problem in a model file shows in two places while the workbench runs. The terminal shows one line for each problem, for example `wishem: problem in /home/ana/games/my-game/product/model/state.json:18:5: the text is not valid JSON`. The tab `Problems` of the dock shows the same problems as a table. The page keeps the last correct picture.

The tab `Problems` shows the number of errors and the number of warnings after its label, also while another tab is selected. Select the tab, or press Right when the tab `Wishes` has the focus. The table has the columns `Severity`, `Message`, `File`, `Line`, and `Thing`. The file is the path in the model folder, for example `state.json` or `definitions/coin.json`. The line is `<line>:<column>`. The thing names the entity, the component type, or the field of the problem, for example `Entity e_1a2b3c4d · Health · Max`. The rows are in this order: errors, warnings, then messages. The row `Message` `The last correct model stays.` shows while a file is not correct. The panel shows at most 100 rows. When the filters or the limit show fewer rows than the list holds, the line `<shown> of <count> shown.` shows above the table. With no problem, it shows `No problems.`

The tab shows a bar of filters above the table. The buttons `Errors`, `Warnings`, and `Messages` each show the number of their problems, and each is pressed at first. Press one to hide the rows of its severity. The box `Filter problems` shows only the rows that hold your text in the message, the file, or the label of the thing. Upper case and lower case are equal. The button `Selected entity only` shows only the rows of the entity that you selected in the entity list: its own rows, and the rows of the component types, scripts, and views of its components. With no entity selected, the panel says `No entity of the product is selected.` When no row matches, the panel says `No problem matches the filters.` The button `Clear filters` presses each severity button, empties the box, releases `Selected entity only`, and moves the focus to the box. It keeps the sort.

Click a column header, or press Enter or Space on it, to sort the rows by that column. A second click turns the order. A row with no value in the column is last in both orders. The sorted header shows an arrow and the direction to a screen reader. The first sort is `Severity`, ascending. The counts of the tab and of the buttons count each problem, also while a filter hides rows. The filters and the sort stay when you select another tab and come back. A reload of the page sets the first values.

When you save a correct file, the rows go away with no reload. After a reload, the table shows the same rows. A failed task of a workbench step also shows in the tab `Problems`, as one error row with the message `The task of the workbench script <script> failed: <error>`. The row goes away when the task has a new result. The problems of the workbench model files show in the terminal only.

A problem in a view of the product shows in the tab `Problems` too, with no error overlay on the page. The file of a row is the name in the views folder, for example `Count.tsx`. These rows show:

- A file in the views folder that Wishem refuses, for example a symbolic link (`Warning`). The terminal line does not change.
- A view file or a sidecar with a syntax error (`Error`, with the line and the column). The stage shows `The view <file> cannot be drawn.` in the place of the view, and the other views draw.
- A sidecar whose `props` is not a map (`Error`). The stage shows `The views of the product are not correct.`
- A sidecar that names a component type that the product does not have (`Error`): `the sidecar <file> names the component type <ID>, which does not exist.` The other views draw.
- A view file that throws when it loads (`Error`): `The view file cannot be loaded: <error>`. The row shows after the next load of the page.
- A view that throws when it draws (`Error`, with the thing `View <name> · <component type>`). The row stays while the error box shows.

While the product runs, the tab `Problems` also shows the faults of the run:

- A script that fails (`Error`): `The script <script> failed at the event <event>: <message>`. The file is `<script>.ts`, with the line of the fault, and the thing is the component. The row goes away when you press `Resume` after the repair.
- A script that waits (`Warning`): `The script <script> waits for ...`. The file is `<script>.script.json`. The row goes away when the field comes back or the script changes.
- A task that fails (`Error`): `The task of the script <script> failed: <error>`. The row goes away with the next result of the task. A task that you stop shows no row.
- The run state `Failed` (`Error`): the message of the failure, with no file. The row goes away when you press `Run` or `Stop`.

Save a correct file, and the row goes away. A view that threw draws again with no action. After a view file that threw when it loaded, the page loads again by itself.

### A row goes to its thing

A row of the tab `Problems` goes to its thing. Click the row, or press Enter or Space when the row has the focus. The row is selected, and the page shows the place of the thing. The focus stays on the row. A line below the table says where the thing shows:

- `Shown in the product panel: <label>`: an entity, a component, or a field. The entity list selects the entity, and the inspector shows it. A component or a field also shows a mark and scrolls into view.
- `Shown in the assets: <label>`: an asset. The asset list shows the asset with a mark.
- `Shown in the component type: <label>`: a component type, a script, or a view. The panel of the component type opens. A row with a script file or a view file and a line shows the tab `Code` with that file, and marks the line.

A row of a view file or of a script file with no thing goes to the tab `Code` of the component type of the file. The component type comes from the thing, or from `componentType` of the sidecar of the file.

Some rows have no place, for example a row of `state.json` with no thing. The line below the table then says `This problem has no place on the page.`. When the thing, or its file, is not in your product now, the line says `<label> is not on the page now.`. The page shows no error in both cases.

A row with a file has the button `Copy location`. It copies `<file>:<line>`, or `<file>` when the row has no line, and the line shows `Copied <text>.`. When the browser refuses, the line shows `The location cannot be copied.`. The text never holds the folder of your computer.

A mark stays until the next go-to, a change of the selected entity, a close of the panel of the component type, or a change of the select `Model`. The color of the mark follows the severity of the row.

A thing with a problem also shows a badge. An item of the entity list shows `Error` or `Warning` for the highest severity of its rows. The tab `Code` of a component type panel shows the same badge for the rows that go to a file of that type. A row of the severity `Message` gives no badge. The badge goes when its rows go.

To use the keyboard, press Tab to move the focus to one row of the table. Up and Down move the focus one row, and Home and End move it to the first and the last row. Enter or Space selects the row. Press Tab to go to `Copy location`, and press Tab again to leave the panel.

## The component type panel

The component type panel shows one component type of your product. To open it, select an entity in the product panel. Then press the name of a component type in the inspector. The panel shows in the place of the product panel. Press `Back to the product panel` to close it. The product panel keeps its selection.

The panel has these rows:

- `Fields`: each field as `<label> · <type>`.
- `Script`: the file of the script and its status.
- `Views`: each view of the type.
- `Used by`: the number of entities that have the type.

The panel has these controls:

- `Rename` (below the heading): type a new label and press Enter or `Save`. The label of the type changes in the panel, in the entity list, and in the inspector. The name of the definition file does not change.
- `Remove component type`: removes the type when no entity and no asset has a component of the type. Else the panel gives the count of the entities and the assets that have it, and says to remove these components first. The removal also removes the definition file. A script of the type stays.
- `Add field`: type a label, select a type of field, and press `Add`. A field of the type `asset` or `asset-list` also asks for an asset type. A field of the type `bytes` also asks for the media types that it accepts.
- `Rename field <label>` and `Remove field <label>` in each row of `Fields`. When entities or assets have a value for the field, `Remove field` shows a check with the count. Press `Remove` to remove the field with its values.

A label of a type or of a field must be new in its place. A message shows when the label exists.

The controls work while the product runs. The running product gets the new definitions. A script that uses a removed field shows as `Script waits`, and the product runs on.

The status of the script is one of these:

- `No script`: the type has no script.
- `From wish`: a wish wrote the code last, for the stored wish that the sidecar holds now.
- `Hand-written`: a person changed the code after the last wish, a wish from the wish box changed a script that has a stored wish of the designer or no stored wish, the stored wish changed and no wish wrote the code for it, or no wish wrote the code.
- `Error`: a handler of the script threw an error. The panel shows the callout `Script error` with the text of the error.

The panel has two tabs. Use the arrow keys to move between them.

- `Wish` shows the stored wish in a prompt box. Change the text and press Enter or `Make a wish`. The agent then writes the script from that text. A type with no script gets a new script. The agent writes the stored wish of a component type when a wish from the wish box adds or changes its script. The panel then shows the line `The agent wrote this wish.`
- `Code` shows an editor for the script file (`scripts/<name>.ts`) and for the view files (`views/<name>.tsx`) of the type. Other files show read-only. Press Ctrl+S or `Save` to write the file. A save with problems writes the file, and the editor marks the lines of the problems. The badge `Not saved` shows while the text differs from the file. A close of the panel with text that is not saved asks first. Press Esc and then Tab to leave the editor with the keyboard.

A type of the product with no script, or with no view, shows the buttons `New script` and `New view` above `File`. A button makes the file `<Name>.ts` or `<Name>.tsx` and its sidecar in the folder `scripts/` or `views/`. The name comes from the label of the type: `Health bar` gives `HealthBar`. When the name is in use, or the label gives no name, a question asks for a name. Type a name, and press `Create`. Press `Cancel` or Esc to close the question. The status line shows `Made <path>.` or the reason that the file is not made. The editor then shows the new code and takes the focus. `New view` reloads the page, and the panel shows again with the tab `Code`. Press `Save` for each file that is not saved before you press `New view`. `Undo` in the bar `Changes` removes the two files of the last `New script` or `New view`.

When you add a field to a type, the prop map of its script or view has no prop for the field. The tab `Code` then shows a callout with the fields and the button `Add to the prop map`. Select the code file or the sidecar of the script or the view to see it. The button adds one prop for each field. A change of the sidecar of a view reloads the page.

A change of the text sends nothing. While a wish of the panel runs, the box shows `Stop`. While a different wish runs, the box is disabled with `A wish runs.`. Press `Undo last wish` in the dock to restore the earlier stored wish and the earlier code.

### Make a component type

1. In the product panel, press `New component type`. Type a label and press `Create`. The panel of the new type opens with `No fields`.
2. Press `Add field` for each field of the type. Type a label, select a type of field, and press `Add`.
3. Add entities with the type. Use a wish, or a script of the product.
4. To remove a field, press `Remove field <label>` in its row. Read the check and press `Remove`.
5. To remove the type, press `Remove component type` and then `Remove`.

Select `Model` before step 1 to choose which model gets the type: the product or the workbench.

## Add images to your product

You add PNG, JPEG, and WebP files to your product with an import. Use one of these two ways:

- Drag the files from your file manager and drop them on the page of the workbench.
- Open the menu `Add image` in the assets section, select `Add image from file...`, and select the files.

To make an image with no file, open the menu `Add image` and select `New image asset...`. A dialog opens with the field `Name` and the fields `Width` and `Height` in pixels. Each field is optional. Give the two size fields together, each from 1 to 1024. With no size, the picture has 32 by 32 pixels. Press `Create`. The workbench makes the asset with a pipeline that has no stage, so its picture is magenta, and opens its image tab. Press `Cancel` or Escape to close the dialog with no asset.

To make an image from a prompt, open the menu `Add image` and select `Generate image...`. The workbench makes the asset with a pipeline that has one `Generate` stage, opens its image tab, and selects the row `Generate`. No dialog opens. Set the values in the panel (see "Generate pictures").

An import needs a component type for images. A new project has the type `Image`. Wishem reads the media type of a file from its bytes, not from its name or from the type that your browser gives. A file with a `.png` name that holds JPEG bytes is a JPEG file. The component of the new asset gets the first type of your product with a `bytes` field that accepts the media type of the file. In a product without such a type, each file shows this result:

```
The product has no component type for images. Make the wish "Add an image type for PNG, JPEG, and WebP files", and then import the file again.
```

When the `bytes` fields of your product do not accept the media type of a file, the file shows `The product imports only <list> files.` The list holds the media types that your product accepts, for example `image/png` or `image/png and image/webp`. A file of a different type, such as a GIF file, shows this result with the list of the types that your product accepts. A file that is not a PNG, JPEG, or WebP image, or that is too large, shows `The file is not a PNG, JPEG, or WebP image, or the image is too large.`

The assets section is below the list of entities in the product panel. It shows one item for each of the last 8 assets of your product: a thumbnail, a name, a short ID, and the number of uses. The name is the value of a `Name` field of the asset. With no such value, it is the name of the asset file with no extension, for example `iron-ring` for `assets/iron-ring.png`. With no asset file, it is the labels of the components. The newest assets are last. The header shows the number of all assets. With more than 8 assets, a line above the items shows a count text such as `8 of 23 shown` and the button `Show all 23`. Press the button to see each asset. Then press `Show the last 8` to see the last 8 assets again. A use is a value of a field of the type `asset` that names the asset, an item of a field of the type `asset-list` that names it, or the `candidate` of an item of a field of the type `image-list`. Each item is one use.

Select an asset in the assets section to see and change it. The inspector shows its picture, its media type, its size, and its number of uses, and the fields of its components. Clear `Asset enabled` to disable the asset. For an image of your product, the button `Edit image` below the header opens the image tab of the asset. A double click on the asset in the assets section does the same.

The pixel view below the header draws each pixel of the picture, with numbers for the columns and the rows. The numbers start at 0. They are the same as `x` and `y`. When the pixels show large, each column and row has a number. When they show small, only each 4th or 8th one has a number, and also the first and the last one. A 4th or 8th one that is too near the last one has no number. The pixel view shows images up to 64 × 64 pixels.

Each file gets one result in the assets section, above the list. A result says `Imported` or says why Wishem did not import the file. You can import up to 20 files at one time. Press `Clear results` to remove the results.

Each import adds a new asset. The asset has no use. To use the asset, select it in the select of an `asset` field in the inspector. The asset file is `assets/<name>.<extension>` in your product model folder. The extension is `png`, `jpg`, or `webp`, as the bytes give it. The name comes from the name of the file. If an asset file already holds the same bytes, the import still writes a new file for the new asset. If another file has the name, the new file gets `-2`, `-3`, and so on, before the extension.

A field of the type `asset-list` shows its assets as a list, each with a thumbnail. Select an asset below the list and press `Add` to add it at the end. Press `Remove` to remove an item. The list shows only the assets of the same model that have the component that the field requires. The list shows the last 8 items. With more than 8 items, a line above the list shows a count text such as `8 of 20 shown` and the button `Show all 20`. Press the button to see each item. Then press `Show the last 8` to see the last 8 items again.

A field of the type `image-list` shows its images as a numbered list. Each item has a thumbnail, the asset that made the image (its name and short ID, or `no candidate`), and its notes as pairs of a name and a value (or `no notes`). The notes are in the order of their names. The list shows the last 8 images, and each image keeps its number. With more than 8 images, a line above the list shows a count text such as `8 of 20 shown` and the button `Show all 20`. Press the button to see each image. Then press `Show the last 8` to see the last 8 images again. The row shows `no value` when the field has no value, and `empty list` when the list has no item. Press `Clear` to remove the value of the field. The panel does not add, remove, or edit an item. The agent and the scripts of your product set the list.

To undo an import, rewind (see "Undo"). The asset goes away. To change the image of an asset, press `Replace image` (see below), or save a new image over its file in `assets/`. The thumbnail changes with no reload.

Rename an asset. Focus its row and press F2. For an asset that is not an image of your product, you can also double-click the row. A double click on an image of your product opens its image tab. Type the new name and press Enter. Press Escape to keep the old name. The row, the header, and each select of the asset show the new name. You can also use the row menu: right-click the row (or press Shift+F10) and choose `Rename`.

Replace the image of an asset. Select the asset and press `Replace image` in its header, or choose `Replace image` in the row menu. Select one PNG, JPEG, or WebP file. Each use of the asset shows the new picture. When the pipeline of the asset starts with a `File` stage, the file is the new `file` of that stage, and the steps after it run again. `Replace image` is disabled for the model `Workbench (tools)` and for an asset that has no image field.

Remove an asset. Focus its row and press Delete, press `Remove asset` in its header, or choose `Remove` in the row menu. A check shows the asset and the number of uses that the removal clears. Press `Remove` to remove the asset. Press `Cancel` or Escape to keep it. To get the asset back, press `Undo: remove <name>` in the bar `Changes`. The undo gives back the asset and each cleared use.

Limits:

- Wishem imports only PNG, JPEG, and WebP files, up to 32 MiB each. An image can have at most 16384 pixels on a side and at most 67 108 864 pixels in all.
- An import of the same file again makes a second asset.
- You cannot select the type of an asset.
- The import needs the running workbench and a product. With the model `Workbench (tools)` selected in the panel, an import adds the asset to your product.

### The pipeline of an image

Each image of your product has a **pipeline**, which the workbench makes and keeps. An image that you import, an image that the agent adds, and an image asset that a hand edit of `state.json` adds each get a pipeline. A pipeline has a list of **stages** in order, and each stage gives pictures to the stage after it. The stage type `File` gives the picture of a file. The stage type `Asset` gives the picture of a different image asset. The stage type `Generate` asks the image service for pictures (see "Generate pictures"). The last part of a pipeline is the **pipeline component**. It takes a picture from the last stage, and puts the **active picture** into your product. A build holds only the active picture.

The size of an image is a setting of its pipeline. The workbench writes it into the fields `width` and `height` of the image component, The workbench does not read these two fields. When you change them by hand, the next run of the pipeline component writes the size of the pipeline into them again. A new project has the two fields in the type `Image`. With a size, the pipeline crops a larger picture and pads a smaller picture with transparent pixels, each about its centre. It does not scale a picture. With no size, the picture keeps its size. With no picture from a stage, the pipeline gives a blank picture, which is magenta when you give no other color. A product whose image type has no field `width` and `height` has no pipelines.

You change a pipeline in the image tab of the asset (see "The image tab"), or you ask the agent. The agent can add a stage, change its settings, move it, turn it off, and remove it. It can set the size, the blank color, and the picture that the pipeline takes. It can run a stage, stop it, select the pictures that it gives, and keep its output.

A stage that is out of date runs by itself when it costs no money. A stage is out of date after a change of its settings, of its input, or of the code of its stage type. A stage **costs money** when its script declares a secret. Such a stage never runs by itself. You start it with its run button in the image tab. Before the agent runs it, the turn of the wish shows the request `Run <stage> of <file>?` with the text `This stage costs money.` and the price, when the stage type gives one. Select `Allow` or `Deny`. The request expires after 10 minutes with no answer. An approval applies only to the run of its question. When the stage changes while the request waits, the agent asks again.

When you save a new picture over an asset file, the workbench does one of two things. A pipeline with exactly one stage, of the type `File`, takes your picture, and the result is your picture, cropped or padded to the size. Each other pipeline writes its own result over your file again, and the terminal shows `wishem: the picture of <file> was changed outside its pipeline, and the result of the pipeline is written again`.

A pipeline needs a product and workbench scripts. A start with no script of the workbench runs no pipeline.

### The image tab

The image tab shows one image asset and its pipeline. Press `Edit image` or double click the asset to open the tab. The tab has the name of the asset. Press `Close <name>` beside the tab, or press `Delete` on the tab, to close it. A tab also closes when its asset leaves the product. A reload of the page keeps the open image tabs and the selected stage of each tab.

The head of the tab shows the picture, the name, the short ID, the media type, the size, and the number of uses. Press `Enlarged view` to see each pixel.

The list `Stages` shows each stage in its order, then the row `Result`. A row shows the name of the stage, its type, the number of its pictures, and a badge: `Working`, `Failed`, `Out of date`, or `Off`. Use the arrow keys or click a row to select it. The panel of the selected row is beside the list. In a narrow column, the panel is below the list.

- `Add step` adds a stage as the last stage.
- The check box `<name> on` turns a stage on and off.
- `Move <name> up` and `Move <name> down` move a stage.
- `Remove <name>` removes a stage.

The row `Result` has none of these controls.

#### The panel of a stage

The panel shows these parts:

- The field `Name`, the type of the stage, and `costs money` for a stage that costs money.
- The run controls. `Stop` ends a run that works. The run button shows for a stage that costs money, after a run that failed or stopped, and for a stage with a problem. The button of a stage that costs money has the name of its action, and the price when the stage type gives one, for example `Generate · about $0.02`.
- The button `Keep the output`, for a stage that costs money, is out of date, and has an output. It keeps the pictures of the stage and runs nothing. The stage is then not out of date.
- The view of the stage type. A stage type with no view shows one row for each setting. Below a view, the panel shows one row for each setting that the view does not map in the `props` of its sidecar. A reference setting has no row. The stage type `File` shows the picture of its file and the button `Choose a file...`, which takes a PNG, JPEG, or WebP file.
- The pictures of all runs, the newest first. The check box `In the output` puts a picture in the output of the stage.

A view of a stage type can start a run that costs money only from a click.

#### The row Result

The panel of the row `Result` shows these parts:

- The fields `Width` and `Height` in pixels, from 1 to 1024. Press Enter to set the size. Clear the two fields to remove the size.
- The field `Blank color`, in the form `#rrggbb`. It is the color of the picture when no stage gives a picture.
- `Input`: each picture of the last stage. The text `Result` marks the picture that the pipeline takes. Press `Use` to take a different picture.
- The pictures of the result.

### Earlier states and pictures

The workbench keeps the earlier states of each image asset. A state holds the active picture, the size, the stages, and their settings. Each change of the pipeline that settles adds a state. The history keeps at most 50 states for each asset. The oldest state goes first.

The history is local. It is the file `.wishem/pipeline-history.json` of the model folder of the workbench, and git does not hold `.wishem/`. A copy of your project from git has no earlier state. The garbage collect on a copy can remove a picture that a state of a different computer names.

The section `Earlier states` is in the image tab. It shows each state, newest first, with a thumbnail of its active picture, its time, and what it changes, for example `Flip turned off`. Press `Restore` to give the pipeline the stages, the settings, the size, and the picture of a state. A restore runs nothing. A state shows `Bytes missing` when its picture files are gone, and its `Restore` is disabled. A restore with several inputs is one step: `Undo` in the bar `Changes` undoes all of them (see "Undo"). The stage of a type whose code changed after the state can run again after the restore. A stage that costs money shows `Out of date` and never runs by itself.

A picture of a run that you select as the output has the badge `Picked`. Each picture has a menu:

- `Make its own asset` makes a new image asset of the picture. The new asset has a pipeline with one `File` stage.
- `Remove` removes the picture from the runs of its stage. A dialog asks you first. `Remove` is disabled for a picture of the output and for a picture that a reference holds. A picked picture, and a picture of an earlier state, need a second confirm in the dialog. `Undo` in the bar `Changes` brings a removed picture back.

`Collect garbage...` in the section `Earlier states` removes the pictures that nothing needs in this image. `Collect garbage of all images...` in the menu `Add image` does the same for each image asset. A dialog shows the number of pictures first, and nothing changes until you confirm. The garbage collect keeps a picture that is in the input or the output of a stage or of the pipeline component, that is picked, that a reference holds, that a state of the history holds, or that a kept picture names in its note `from`. `Undo` in the bar `Changes` undoes the garbage collect.

The agent has the tools `listPipelineStates`, `restorePipelineState`, `removePictures`, `collectGarbage`, and `promotePicture` for the same actions.

### Generate pictures

A `Generate` stage asks the image service PixelLab for pictures. It costs money, so it never runs by itself. It needs the key `pixellab`. With no key, the panel shows `Generate needs the key pixellab. Add it in Settings.`, and the run button is disabled (see "Secrets").

The view of the stage has these fields: `Prompt`, `Width` and `Height` (each from 32 to 400 and a multiple of 4; with no value, 64), `Number of pictures` (from 1 to 8), and `Transparent background`. Below the view, the panel has the row `service`, the address of the service. With no value, the stage uses the PixelLab service. The line below the fields shows the price, for example `About $0.08 for 1 picture`. For an empty prompt it shows `Write a prompt.`. For a size with no known price it shows `The price is not known.`. The price is an estimate. The head of the image tab shows `Cost`, the sum of the real prices of the stage runs. The assets section shows `Cost of all images`.

Press `Generate` to start a run. The stage shows `Picture <k> of <count>` with the seconds, and `Stop` ends the run. Each picture has a label such as `Generate 1.2` and shows what made it: the prompt, the references, the pictures of a refine, and the price. `Generate more` adds a new batch to the output and keeps the earlier pictures. A run that fails or stops after some pictures keeps them and shows a problem, for example `2 of 4 pictures were made: The task was stopped.`.

A **reference** is a picture that guides the new pictures. The control `References` has the menu `Add a reference`, with `An image asset...` and `A picture of this asset...`. A stage has at most 4 references. Each reference has a name, which you can change.

- A reference to an image asset follows the picture of that asset. When the picture of that asset changes, the stage is out of date and shows the new picture of the reference. A reference cannot make a loop of assets.
- A reference to a picture of this asset stays fixed.

To refine, select one or more pictures with `Refine from <label>`, write `Instructions`, and press `Refine`. The new pictures show `from <label>` and are results of the stage.

The stage type `Asset` has one setting, a reference to an image asset. Its output is the picture of that asset, so the pipeline of one image can use the result of another image. Add it with `Add step`, and set the reference with `Add a reference`.

The agent can set the references of a stage with the tool `setReferences`. Before it runs a `Generate` stage, it asks you, with the price (see "The pipeline of an image").

### Your own stage types

A wish for a step, a filter, or a stage of an image makes a **stage type** of your project, for example `Make a stage that flips the picture left to right`. The agent adds a component type to the workbench, and writes its script in `workbench/scripts/`. It can also write a view in `workbench/views/react/`, which the panel of a stage of the type shows. `Add step` lists the new stage type at once. You do not start the workbench again. Add the stage there, or ask the agent to add it.

A stage type of your project runs as each other stage does. When its script declares a secret, its stages cost money, and you start each run.

The stage types that come with Wishem cannot be changed. When you want a different behaviour of one, ask the agent for your own copy, for example `Make my own copy of the File stage that ...`. The agent makes a **derived stage type**: a copy of the component type, the script, and the view under a new name in your project. A change of the copy does not change the original, and a later version of Wishem does not change your copy. `Pipeline` is not a stage type, so it cannot be copied.

The agent does not remove the component type of a stage type that a pipeline uses. It names the images, and you remove their stages first. But the agent can remove the script of such a stage type. When the script of a stage type is gone, a pipeline that uses it shows the problem `The stage <name> has no stage type. Its script is gone.` The pipeline skips that stage.

An undo is a rewind (see "Undo"). The undo of the wish that made a stage type also removes each later change, for example the stages of that type that you added after the wish. The undo check lists each later change before it goes.

## Where each part of your product goes

| Part                          | Place                                                                       |
| ----------------------------- | --------------------------------------------------------------------------- |
| Component types               | `product/model/definitions/*.json`                                          |
| Entities                      | `product/model/state.json`                                                  |
| Scripts                       | `product/scripts/<Name>.ts` and `product/scripts/<Name>.script.json`        |
| React views and their sidecar | `product/views/react/<Name>.tsx` and `product/views/react/<Name>.view.json` |

You can add these files while the workbench runs. The product panel and the list of views change with no restart. A running construct loads a changed script again (see "Change a script while the construct runs"). A change of a file in a sub-folder of `scripts/` needs a `Stop` and a `Run`.

A view that New view makes imports Props from ./<Name>.view.gen.js. The code check of the workbench makes this file in memory, and a run removes the type import, so the file is not on the disk (issue #733). A text editor outside the workbench shows the import as unknown. In a view that you write by hand, you can import the same file or write the types of the props.

The sidecar holds `kind`, `componentType`, and `props`. The entry `props` is the prop map. It maps the name of each prop to the ID of a field of the component type. A name starts with a letter and has only letters and digits. The code of the view uses only the names of the map. A change of a label does not change the map. While the workbench runs, it writes the prop map of each sidecar that has no `props` entry. It makes one name for each field, from the label of the field. It does not change a map that exists.

```json
{
  "kind": "react",
  "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
  "props": { "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }
}
```

## Change a script while the construct runs

Save a script file while the construct runs. Wishem loads the scripts again. The construct keeps its state: the count does not go back to the count of the model. The construct runs the new code from the next tick. The terminal shows one line for each reload:

```
wishem: construct play: the scripts are loaded again (version 2): Count
```

A script keeps no state at the top level of its file, because each reload loads the file again. Keep state in the fields of the model.

`Step back` and a rewind run the code that was current at that tick. After `Step back`, the next `Step` runs the new code.

If a file has an error, the run bar shows a line and the construct runs the earlier code:

```
The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: <message>. The construct runs the earlier code.
```

Correct the file and save it. The line goes after the next reload.

If a script fails at an event, the run bar shows the line of the fault and the status is `Paused`. Correct the script and save it. The line then ends with `The construct has the new code. Press Resume to continue.` Press `Resume`. The line goes, and the construct runs the new code. `Stop` and `Run` also work, but they start the construct again from the state of the model.

A script waits when its prop map names a field that its component type does not have, for example after an undo that removes the field. A wait is not a fault: the time runs, and the other scripts run. The components of that type get no event. The product panel shows the badge `Script waits` on each entity with such a component, and the callout `Script waits` names the missing field. The terminal shows one line:

```
wishem: construct play: the script Color waits for the field <field> of the prop "phase"
```

The script runs again when the field comes back, or when you save a prop map that names no missing field.

- A component can get no `start` while its script waits, also at `Run`.
- `Stop` and `Run` do not help while the field is missing.
- The return of the field sends no `reload`.

If a script needs a value from `start`, set the value in `reload` too, or use a default.

### A script that cannot be loaded

When a script of the product cannot be loaded, the workbench still starts. The terminal prints the line of the problem and then `wishem: the workbench starts with this problem; the problems panel shows it`:

```
wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded: <message>
wishem: the workbench starts with this problem; the problems panel shows it
```

The tab `Problems` shows the problem with the file and the script. Correct the file and save it. The workbench checks the scripts again after each save, also while the construct does not run, and the problem goes when the check passes. `Run` of a construct fails while the problem stays. A fault of the workbench scripts still stops the start.

## What a script can reach

A script runs in a Node.js process with the permission model. A script reads the files of its own folder and the code of Wishem. In the checkout of Wishem, it also reads the packages that the links of pnpm reach, for example `sample-product` with its `model/state.json`. A product script of a project also reads the packages of `product/`, and a workbench script the packages of `workbench/` (see "Packages"). It keeps an open channel to the workbench, and it can send a message on it. It cannot write a file, start a process, or start a worker thread, and it sees no environment variable. An attempt gives the fault `ERR_ACCESS_DENIED: <message>`, and the run bar shows it. A script that Wishem loads again after you change a file has the same reach: the same process, the same flags, the same environment, and no flag that the reload adds. The network is not limited. The permission model stops mistakes. It is not a boundary against code that is written to attack, so run only scripts that you trust.

## Write a workbench script

The workbench has scripts of its own. A project has them in `workbench/scripts/`. The script `AppBar` counts the renames of the title in the field `renames`, and it handles the button `Reset title`. A workbench script has the same files and the same handlers as a product script. The sections "Where each part of your product goes" and "Change a script while the construct runs" describe those files and the reload.

To change the script, edit `workbench/scripts/AppBar.ts` while the workbench runs. The terminal shows one line for each change:

```
wishem: the scripts are loaded again (version 2): AppBar
```

A handler that writes a field shows one line in the terminal:

```
wishem: the script AppBar set renames of c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05 (input 2, store/set-field)
```

### The button of a view

A view calls `wishem.send(name)` to send a custom event. The name has lowercase letters, digits, and hyphens. The script of the component of the view needs a handler with that name. An event can also carry values (numbers, texts, and booleans), for example the direction of a move. The button `Reset title` calls `wishem.send('reset-title')`, and the handler `reset-title` of `AppBar` sets the title. A write of a handler does not send `changed`.

If the workbench refuses the event, a line shows below the bar. Example: `The title is not reset. A fault of the script AppBar holds the construct.`

### The status of a task

A script can have a task: a handler that can take a long time, for example a request to an image service. A view reads the status of the task of its component in `wishem.task`, and it stops the task with `wishem.stopTask()`.

A view of the workbench can show the status with the component `TaskStatus` of `@thrashplay/wishem-ui`:

```tsx
import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { TaskStatus } from '@thrashplay/wishem-ui'

const Status = ({ wishem }: { wishem: ViewTools }) => <TaskStatus task={wishem.task} onStop={wishem.stopTask} />

export default Status
```

A view of your product cannot import `@thrashplay/wishem-ui`. It shows the values of `wishem.task` itself.

`TaskStatus` shows one of these badges:

- `Idle`: no task runs.
- `Working`: the task runs. The text beside the badge gives the event and the progress of the task.
- `Failed`: the task failed. The text below gives the reason. A task that you stop shows `The task was stopped.`
- `Interrupted`: a rewind or a restart ended the task. The task does not start again by itself.

The badge `Out of date` shows when a value that the last result was made from is now different. Run the task again to get a new result. When you put the old value back, the badge goes. The workbench keeps this mark after a restart, in `.wishem/tasks.json` of `workbench/model/`. A product in the stage or in a build starts with no mark.

The badge `Cycle` shows when a chain of tasks makes a cycle: a task writes through a reference, and the chain of these writes comes back to a component of the chain. When a write enters the cycle, the workbench refuses it, and applies no write of that task result.

- A task whose write was refused shows `Failed`, and the text below shows the cycle. If an event waits for this task, the task starts again immediately. It then shows `Working`, `Cycle`, and the line `A chain of tasks makes a cycle:`, and not the error.
- The component that the refused write names as its target also shows `Cycle`. If its task has no error, the line `A chain of tasks makes a cycle:` below shows the cycle.

To end the cycle, change the reference. Then send again the event that started the chain.

The badge goes from a component when a new event starts its task. A task that starts for an event that waited keeps the badge. A restart of the workbench also removes the badge.

While the task works, `TaskStatus` shows `Stop`. If the workbench refuses the stop, the text `The task is not stopped.` shows with the reason.

### A click in the stage does nothing

A view of your product in the stage takes only custom events and the stop of a task. A custom event is `wishem.send(name)` with a handler of the same name in the script of the component type. The stop of a task is `wishem.stopTask()`. The stage refuses each other input of a view, so the click does nothing.

When the stage refuses an input, a message shows below the stage: `The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.` The message stays until the next refusal or until the product stops. It does not take the focus from the game.

When a click does nothing, send this wish: `Use a custom event for the click.` The agent then changes the view to send a custom event and writes the handler. The game works in the stage and in a build.

### A fault and Resume

If a handler throws, the workbench holds the scripts. The page shows the callout `Script error` with the text of the fault:

```
The script AppBar failed at the event changed: boom. Correct the script, then press Resume.
```

While the callout shows, no handler runs. You can still change the title and the other fields. Correct the script and save it. The callout then says `The construct has the new code. Press Resume to continue.` Press `Resume`. The held events run with the new code, and the callout goes.

### Undo

An undo is a rewind. The bar `Changes` gives the undo and the redo of the steps of a person, and the dock gives the undo of a wish. A rewind restores the model and the part of the scripts of the target. The writes of a handler go back with their input. A wish that writes a script or a view sends one input for each write, so one undo of the wish restores the code that the wish wrote, and removes each script and view that the wish added. The agent writes only a path that is state, so an undo never removes another file. You cannot undo a write of a script alone.

A rewind also takes the code files back: the scripts, the views, the sidecars, and the text helper files of the workbench and of the product. Each file goes back to its text at that position. This includes a hand edit that you made later, and a file that no wish changed. A definition and the code that uses it go back together.

Wishem moves each file that the rewind replaces to `.wishem/replaced/<time>-<4 hex>/` of the model folder (`workbench/model/` or `product/model/`), with its name, in the folder `scripts/` or `views/`. The terminal shows a line for each write and for the rewind:

```
wishem: wrote <path> (the file before it: <model folder>/.wishem/replaced/<time>-<4 hex>/scripts/<file>)
wishem: the rewind replaced hand edits of scripts/Count.ts, views/Count.tsx. They are in <folder>. A rewind to 41 restores them.
```

To go back to the hand edits, rewind to the number in the line (41 in the example). Do this in the same run, because the record holds the undone positions. Or copy a file from the folder. Wishem never removes the folders of `.wishem/replaced/`. You can remove them. A person who removes `.wishem/` also removes them.

These files are code files:

- In `scripts/`: `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs`, and `.json`.
- In `views/`: `.ts`, `.tsx`, `.mts`, `.js`, `.jsx`, `.mjs`, `.json`, `.css`, and `.svg`.
- A file is not a code file when its name ends with `.script.gen.ts`, `.view.gen.ts`, `.test.ts`, or `.test.tsx`, when it is in a sub-folder, or when it is not a regular file. A file of more than 256 KiB is not kept.

Some limits apply:

- An undo restores no file of a sub-folder. It removes no file that was not state at that position. The terminal shows `wishem: <path> is not removed: it was not state at that position`.
- A program that opens a file that Wishem writes gets the old file or the new file, never no file. When Wishem removes a file, the path has no file for a very short time (about 0.06 ms, at most 5 ms). A program that opens the file then gets an error, and the program must tell you. Save the file again after an error.
- A program that keeps a file open and writes later writes to the replaced file, not to the path. When the model folder is on a different file system, Wishem copies the file. A text that a program writes through an open handle after the copy is lost.
- When the file system of a folder has no hard links, the terminal shows `wishem: the folder <path> has no hard links, so a save at the moment of a write can be lost`. The line comes before the first write. Wishem keeps the text that it replaces.
- When the workbench stops during the removal of a file, the file can be missing. At the next start, Wishem puts it back and prints `wishem: <path> was put back: a write of it did not end`. After a crash, start the workbench one time before you run `wishem build`.
- When the start of a product construct failed with edited code, a rewind restores the files. Press `Run` (`Stop`, then `Run`) after the rewind to run the restored code.
- In an installed workbench (`wishem workbench`), Wishem writes nothing in the install. The views of the install are in no state: an undo does not restore a save of a view in the install. An undo restores the views in `workbench/views/react/` of your project.

### What a workbench script can reach

A workbench script runs in a Node.js process with the permission model. It reads the code of Wishem and its own folder. In the installed workbench, it also reads the whole `node_modules` folder of the installed workbench. In a project, it also reads the packages of `workbench/` (see "Packages"). It does not read the other files of your project. It cannot write a file, start a process, or start a worker thread, and it sees no environment variable of the workbench. An attempt gives the fault `ERR_ACCESS_DENIED: <message>`, and the callout shows it. A workbench script has no network. The permission model stops mistakes. It is not a boundary against code that is written to attack, so run only scripts that you trust.

### When the script process fails

If a handler does not end in 5 seconds, or the script process ends, Wishem stops that process. The callout says `The workbench scripts stopped: <message>`, and it has no `Resume` button. The terminal shows this line:

```
wishem: the workbench scripts stopped: <message>. Restart the workbench to run scripts again.
```

You can still change the title and the other fields, and an undo still works. No handler runs again. Press Ctrl+C and start the workbench again to run the scripts.

If the scripts cannot be loaded at the start, the workbench prints `wishem: the workbench scripts are not correct: <message>`, starts no server, and ends with exit code 1. A project of an earlier version has no `workbench/scripts/` folder and runs no workbench script.

## Secrets

A secret is a key that a script needs, for example the key of an image service. The secret store holds the keys of all your projects. It is one file of your user, outside each project: `$XDG_CONFIG_HOME/wishem/secrets.json` or `~/.config/wishem/secrets.json` on Linux and macOS, and `%APPDATA%\wishem\secrets.json` on Windows. The line `wishem: secret store at <file>` in the terminal shows the file at each start. No key is in the model, in the record, or in a file of the project.

### Needs a key

A script declares the secrets that it needs in the key `secrets` of its sidecar, for example `"secrets": ["fake-image"]`. When the store does not hold a secret of the script, the panel of the component type shows the badge `Needs a key` in its header and in the row `Secrets`. The row shows a field `Key of <name>`. Type the key, and press `Save key`. The row then shows `Stored`, and the header has no badge. The page does not show the key again.

### The panel Settings

The panel `Settings` is in the tab `Settings`. Its group `Secrets` shows the file of the store and the name of each secret. It never shows a value.

- `Replace` opens a field `New value of <name>`. Type the new key, and press `Save key`.
- `Remove` asks first. Press `Remove` in the check to remove the secret. A script that declares it then shows `Needs a key` again.

### A hand edit

You can edit the file of the store in a text editor. The page reads the file again when its window gets the focus. A file that is not correct shows as an error in the panel `Settings` and in the row `Secrets`. The page does not show the text of the file.

### A secret in a task

A task is a handler that `task()` of `@thrashplay/wishem-scripts` marks. A script uses a task for work that takes time or needs the network. Only a task gets the keys, in `context.secrets`. A handler that is not a task has no `secrets`. A task gets the secrets that the sidecar of its script declares, and each run reads the store again.

```json
{ "componentType": "ct_...", "props": { "note": "fld_..." }, "secrets": ["fake-image"] }
```

The generated type `Handlers` knows the declared names. The generated file `<Name>.script.gen.ts` gives only types. After you change `secrets`, the script runs without a new file. The installed workbench has no command that writes the file. Only a checkout of the repository has one: `workbench-app/scripts/generate.ts`.

```ts
import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Shot.script.gen.js'

export default {
  shout: task((_props, { secrets }) => Promise.resolve({ note: secrets['fake-image'].toUpperCase() })),
} satisfies Handlers<'shout'>
```

A task fails with `The secret "<name>" is not in the secret store.` when the store does not hold a declared secret. A store file that is not correct or that cannot be read also fails the task. The status of the task then shows the text of the error, with the path of the store file.

Wishem guards against a key that leaves a task by accident:

- A task result that holds a key is refused: `The task result holds the value of the secret "<name>". The result is refused.` No write of the result applies.
- A put of bytes that hold a key is refused: `The put holds the value of the secret "<name>". The put is refused.` A get whose hash holds a key is refused: `The get holds the value of the secret "<name>". The get is refused.`
- An error, a progress message, and a line of the terminal show `[secret <name>]` in place of a key.
- The guard checks each key that the task process got since its start. Thus it also finds a key of a different task, and an old key after `Replace`.

The guard finds the exact text of a key, its URL-encoded text, and its JSON-escaped text. It finds no other form. For example, a key in upper case or in base64 passes.

The guard does not stop code that is written to send a key away:

- A task has the full network. On Node.js 24 the permission model does not limit the network. On Node.js 26 a task process has `--allow-net`. A task can send a key to each address.
- A script with the code of a designer can ask for each name of the store, and it can read the raw `run` message that carries the keys. Wishem does not guard this ([#1356](https://github.com/twin-digital/opus/issues/1356)).

Run only scripts that you trust.

Each place reads the store of its own process:

- The workbench uses its own store, for its scripts and for the product construct.
- `wishem start` uses the store of the user who runs it.
- A product build uses the store of the user who runs `node run.mjs`. The build holds no key. On a computer whose store does not hold the key, the task fails with `The secret "<name>" is not in the secret store.` A build can ask for each name of that store.

`WISHEM_SECRETS_FILE`, an absolute path, selects a different store file. With a relative path, the workbench does not start. `wishem start` and a build start, and each task that declares a secret fails with `WISHEM_SECRETS_FILE must be an absolute path.`

## Packages

A project is a pnpm workspace with two packages: `product` and `workbench`. The files `pnpm-workspace.yaml`, `workbench/package.json`, and `product/package.json` describe them. The root of the project has no `package.json`. The project has one lockfile, `pnpm-lock.yaml`, at the root. (**Agreed**)

Each side has its own packages:

- A product script imports only the packages of `product/package.json`.
- A workbench script imports only the packages of `workbench/package.json`.
- A package imports only the packages that its own `package.json` declares. A package with an undeclared dependency does not load.

An import of a package of the other side fails with `Cannot find package '<name>'`. (**Agreed**) A package in `dependencies` is a package that the script can import. A package in `devDependencies` gives only types. The agent checks this before it says that a script is correct, and it names a package of the other side in its problem text.

### The panel Packages

The panel `Packages` is in the tab `Packages`. It shows a list for `Workbench` and a list for `Product`. A row shows the name, the range, the installed version (or `Not installed`), and `dev` for a package of `devDependencies`. A `package.json` that is not a JSON object shows `<side>/package.json is not a JSON object. Correct the file.` in place of its list.

To add a package, type the name and the range in the form, select the side, and press `Add package`. The first range is `latest`, and the first side is `Product`. The page shows a problem of the name or the range under its field and sends nothing. The workbench changes the `package.json` of the side and installs the packages. The panel needs no approval. The badge in the header shows `Installing`, and then `Installed`. An add that the workbench refuses shows `Not added.` and the reason, and the form keeps its values.

To remove a package, press `Remove` on its row. The row shows a check with the scripts of the side that import the package, or `No script imports <name>.`. Press `Cancel` to close the check and keep the package. Press `Remove` in the check to remove the package. A script that imports a removed package fails to load after `Stop` and `Run`, or after a restart of the workbench.

You can also change `workbench/package.json` or `product/package.json` with a text editor. The badge then shows `Needs install` and the panel shows `A package file changed on the disk.` Press `Install` to install the packages.

When an install fails, the badge shows `Install failed`, and the callout `The install failed` shows the message and the lines of pnpm. When the install changes the version of a package, the callout `New versions` names it. Press `Stop` and `Run` to load a new version in the product. Save a workbench script to load a new version in the workbench scripts.

After an install that adds a package to the workbench or changes a version, the next load of the workbench scripts starts them again in a new process. You do not restart the workbench, and the values stay. The terminal shows this line:

```
wishem: the workbench scripts started again in the process 4377 to load png.
```

Before this line, the terminal can show `wishem: the scripts cannot be loaded again: <file>: ... Restart the workbench to load <name>.` for the same save. When the line of the new process follows, you do nothing.

The workbench does not start the scripts again while a task runs or while a workbench script has a fault. When a task ran at the install, save a workbench script after the task ends. When a script has a fault, correct it and save it, press `Resume`, and then save a workbench script again. When the correction imports the new package, `Resume` runs the earlier code, and the script can fail again. In that case, press Ctrl+C and start the workbench again. When the new process cannot load the scripts, the terminal shows `wishem: the workbench scripts did not start again: <message>. The earlier process runs.` Correct the script and save it.

After an install that adds a package to the product or changes a version, the next load of the product scripts starts `play` again in a new process. You do not press `Stop` and `Run`. The page stays open, the link address does not change, and the values stay: the count, the tick, and a paused or running time. The terminal shows these lines:

```
wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: The package noise was installed after the start of play. Play starts again to load noise when no task runs and no fault is held.
wishem: construct play: the scripts are loaded again (version 3): Count
wishem: construct play started again in the process 5388 to load noise.
```

`play` does not start again while a task runs or while a script has a fault. When the last task ends, or when you press `Resume` after a correction, `play` starts again with no save. When the new process cannot load the scripts, the terminal shows `wishem: construct play did not start again: <message>. The earlier process runs.` Correct the script and save it. When the earlier process ended before or during the restart, the line ends with `The earlier process ended.`, and `play` stops. Press `Run` to start `play` again.

`Step back` goes back at most to the restart. At the restart, the page shows `The construct has no tick to step back.`

`Reinstall all` in the header installs each package again. It is disabled while an install runs.

A `package.json` of a side looks like this:

```json
{
  "name": "product",
  "private": true,
  "type": "module",
  "dependencies": { "noise": "^1.0.0" },
  "devDependencies": {}
}
```

### A package that the agent asks for

The agent adds a package with the tool `addPackage`. It asks only when your wish needs a package. The agent reads the guide topic `packages` before its first ask.

The ask shows a request in the turn of the wish. The request gives the package name, the side (`workbench` or `product`), the version, the range that goes into `package.json`, the size of the package, the number of its dependencies, and the install script. The version is the highest version of the range that is at least 24 hours old. The size is the unpacked size of the package itself. The request shows only the install script of the package itself. It does not check the install scripts of the dependencies of the package. The workbench runs no install script, so a package with an install script can fail.

Select `Allow` or `Deny`:

- `Allow`: the workbench adds the package to the `package.json` of the side and installs it. The agent gets the installed version, the import names of the package, and the types of the package.
- `Deny`: the workbench adds nothing. The agent does not ask for that package again in the wish, and it says in its reply what needs the package.

The wish waits for your answer. The rest of the wish stays live. A request expires after 10 minutes with no answer. The workbench then adds nothing, and the wish goes on. A call of the agent ends after about 4 minutes with the result `pending`. The agent can repeat its call while it waits, and a repeated call for the same package, range, and side shows no second request. The agent can have only one request at a time. The wait is not part of the 15 minute limit of a wish.

A package that you add in the panel `Packages` needs no request. When the agent asks for a package that the side already has with the same range, the agent gets the types and no request shows. The agent removes a package with `removePackage`, and no request shows for a removal. A script that imports a removed package fails to load after `Stop` and `Run`, so the agent changes each such script in the same wish.

One undo of the wish removes the package that the wish added, and removes the request lines of the wish.

The approval is a check by you. It is not a boundary against a script that is written to attack. A package that you allow runs in your scripts under the permission model of scripts (see "What a script can reach"), and that model stops mistakes only. Allow only a package that you trust.

### The install at the start

Wishem includes a pinned pnpm (11.25.0). You install no package manager. (**Agreed**) The workbench runs this pnpm and does not read `PATH`. A different pnpm that you run in the project works too, because no file has a `packageManager` field. (**Agreed**)

At each start, `wishem workbench` installs the packages of the project before it starts the workbench. The terminal shows two lines:

```
wishem: install the packages with pnpm 11.25.0
wishem: the packages are installed
```

An install with no change takes about one second. The install writes `pnpm-lock.yaml`, `product/node_modules/`, `workbench/node_modules/`, and `node_modules/.pnpm/`. `node_modules/` is in `.gitignore`.

pnpm keeps the downloaded packages in the store of your user, which is the default store of pnpm. Wishem sets no other store. All projects of your user share it. An install with no network uses the packages that the store holds.

pnpm reads the `.npmrc` file of your user and the `.npmrc` of the root of the project. These files set the registry and the tokens. When the root `.npmrc` changes while the workbench runs, the workbench refuses each install. Restore the file, or restart the workbench. pnpm gets the environment of the workbench, so the proxy variables of your shell apply.

### No install script runs

The install runs no install script of a package, no lifecycle script of a `package.json` of the project, and no code of a `.pnpmfile.mjs` of the project. An entry of `allowBuilds` in `pnpm-workspace.yaml` does not change this: the workbench does not honor it. The install of a package with an install script ends with exit code 0, and the script does not run.

### An install that fails

When the install fails, the terminal shows the last lines of the output of pnpm, and then the warning. The workbench starts:

```
wishem: pnpm: [ERR_PNPM_META_FETCH_FAIL] GET http://127.0.0.1:9/is-odd: fetch failed
wishem: pnpm: This error happened while installing a direct dependency of /home/me/my-game/product
wishem: warning: the install of the packages failed (exit code 1). The workbench starts with the packages that node_modules holds.
```

With no network, a package that is not in the store fails in a few seconds. An install that does not end in 300 seconds stops, and the terminal shows `wishem: warning: the install of the packages did not end in 300 seconds. The workbench starts with the packages that node_modules holds.` Press Ctrl+C or send `SIGTERM` during the install to stop pnpm and the command.

### A project of an earlier version

A project that has no `pnpm-workspace.yaml` becomes a workspace at the next start. The workbench writes the missing files and replaces none. It adds `node_modules/` to `.gitignore` when `.gitignore` has no such line. The terminal shows one line, once:

```
wishem: the project is a pnpm workspace now: wrote pnpm-workspace.yaml, workbench/package.json, product/package.json, .gitignore
```

The line names only the files that the start wrote or changed.

### A lockfile of a different package manager

Wishem installs with pnpm. When the root, `workbench/`, or `product/` has a `package-lock.json` or a `yarn.lock`, each start prints a warning, changes no file, and starts the workbench:

```
wishem: warning: the project has product/package-lock.json. Wishem installs the packages with pnpm and does not read this file.
```

### A link out of the project

A script of a side imports the packages of its side. A workbench script, and the check of the product scripts, can read only the packages of their side and the packages that those use. A product script in `play` can read only the packages of the product and the packages that those use. It cannot read a package of the workbench, or `node_modules/.pnpm/lock.yaml`, by its path.

A side can use so many packages that their read paths do not fit on the command line. Then the workbench scripts, the product scripts in `play`, or the check, of that side can read each package in `node_modules/.pnpm/`. For the workbench scripts, the start prints a warning, here for 180 packages. For `play`, the terminal shows the same warning with the prefix `wishem: construct play: ` and the side `product/`. After a later install that only adds a package, `play` reads the new package and does not start again. After a later install that changes the version of a package of the product, `play` starts again. The warning of the workbench scripts is:

```
wishem: warning: the scripts of workbench/ use 180 packages, which are too many read paths for the command line. They read each package of node_modules/.pnpm.
```

The check of the product scripts prints no warning.

The package code is not data of your project. The model stays unreadable. A link in these folders whose target is outside the project (for example `"x": "link:../outside"`) gives the script no package. The start prints a warning for each such link:

```
wishem: warning: the link product/node_modules/x leads to /home/ana/outside, which is outside the project. The scripts of product/ import no package.
```

For a link in `node_modules/.pnpm`, and for a link at `node_modules` itself, the last sentence is `The scripts of the project import no package.`

### Packages and a build

`wishem build` bundles the packages that your product scripts import into `construct.mjs`. A package of `devDependencies` is not a product package, and a package that no script imports is not in the build. The build holds what the workbench runs: the command installs no package. Start the workbench one time, so that it installs the packages, then build.

When a package of `dependencies` of `product/package.json` is not installed by the workbench, the command writes no file, prints one line for each such package, and ends with exit code 1:

```
wishem: the package late of product/package.json is not installed. Start the workbench to install the packages, then build again.
```

A real folder in `product/node_modules/` (for example, from a different package manager) is not an installed package. Start the workbench to install it again.

The build bundles only the files of your product: your product scripts, and the files of your product packages (the packages in `dependencies` and the packages that they use). An import that leads to a different file stops the build. This includes an import with a query (for example `?raw`) and an import of a file of `product/model/` or `workbench/`. The command writes no archive, prints one line, and ends with exit code 1:

```
wishem: the package leak 1.0.0 imports ../../../../../product/model/state.json?raw, which is not a file of a product package
wishem: the product script Count.ts imports ../model/state.json, which is not a file of the product scripts folder or of a product package
```

A link in `node_modules/` that leads out of the project stops the build before the command writes a file:

```
wishem: the link product/node_modules/x leads to /home/ana/outside, which is outside the project. A build bundles no file outside the project.
```

A view cannot use a product package. A view that imports a product package stops the build:

```
wishem: the view Count.tsx imports the package leak; a view cannot use a product package
```

After the bundles, the command checks that `construct.mjs` loads. It starts `construct.mjs --check` in a Node.js process with the permission model and an empty environment. The process runs the top-level code of your scripts and of your packages, and ends. The check takes at most 20 seconds. The command removes the source map of `construct.mjs` after the check.

A package that cannot run in the product construct stops the build. The command prints one line with the name and the version of the package, writes no archive, and ends with exit code 1. The reason is one line of at most 500 characters:

```
wishem: the package selfread 1.0.0 cannot run in the product construct: ENOENT: no such file or directory, open '/home/ana/my-game/build/my-game/data.txt'
wishem: the package native-lazy 1.0.0 cannot run in the product construct: [PARSE_ERROR] Invalid Character `\u{0}`
```

A package that throws when it loads, or that Node.js cannot resolve (for example a package with only the export condition `browser`), stops the build in the check of the scripts. The command prints the package line, and then the line of the check:

```
wishem: the package browser-only 1.0.0 cannot run in the product construct: ERR_PACKAGE_PATH_NOT_EXPORTED: No "exports" main defined in ...
wishem: the product scripts are not correct: Count.ts: the code file cannot be loaded: ERR_PACKAGE_PATH_NOT_EXPORTED: No "exports" main defined in ...
```

A script that throws when it loads gives only the line of the check.

A package that reads a file next to its code file when it loads fails in the build, because the build holds only the bundle. A package that requires a native addon (a `.node` file) fails in the bundle.

When the load check fails and no package is the cause, the line names the scripts:

```
wishem: the product scripts cannot be loaded in the build: <reason>
```

When the load check does not end, or ends with no answer, the command prints one of these lines:

```
wishem: the load check of construct.mjs did not end in 20 seconds
wishem: the load check of construct.mjs ended with exit code 1
```

To run a build, use `node run.mjs`. `node construct.mjs --check` is a diagnostic. A package can read `--check` in `process.argv` and act in a different way, so the check does not prove that a package is safe. The permission model of `run.mjs` is the boundary.

## Keep a play-test

A **kept play-test** is a check that stays in your project. It holds steps (advance the time, send an event, set a field) and the values that the product must have after a step. The agent runs a play-test with the tool `playTest`. The agent keeps one with the tool `keepPlayTest`, only after the run passes.

A kept play-test is a file `product/tests/<name>.playtest.json`. The name has lowercase letters, digits, and single hyphens. The file looks like this:

```json
{
  "rule": "3 ticks add 3 to count",
  "steps": [{ "advance": { "ticks": 3 } }],
  "expect": [{ "step": 1, "component": "c_3b9f…", "field": "fld_ef08…", "value": 3 }]
}
```

An expected value names its component and its field by ID, so a rename of a field does not break the file. The file has 1 to 200 steps and 1 to 50 expected values. A kept play-test changes no file of the project when it runs.

### A wish that keeps a play-test

Send a wish like this: `Keep a play-test: 3 ticks add 3 to count.` The agent runs the steps, checks the values, and keeps the file. The change of the wish lists the file `tests/count-adds-three.playtest.json`. One undo of the wish removes the file. You can also write or edit a file in a text editor. The workbench reads it like a script.

The agent can also list, read, remove, and run the kept play-tests of the product. A run that fails gives one line for each failure and keeps nothing.

### Run the kept play-tests

Run this command in the project, or give the folder:

```bash
wishem test
wishem test my-game
```

```
wishem: 2 kept play-tests in /home/ana/games/my-game/product/tests
pass count-adds-three
FAIL hero-defeats-slime: step 3: Body (c_5d1e…) field Defeated (fld_77a0…): expected true, got false
wishem: 1 passed, 1 failed
```

The command runs each file in the order of the names, in a new product construct with no clock. It writes no file and starts no workbench. Each play-test has one line: `pass <name>` or `FAIL <name>: <problem>`. The problem names the step, the component, the field, the expected value, and the value of the run. A script that fails, or a step that the product refuses, gives its message. A file that is not correct (for example, not JSON) gives `FAIL <file>: <problem>`, and the other play-tests run.

| Exit code | Meaning                                                                          |
| --------- | -------------------------------------------------------------------------------- |
| `0`       | Each play-test passes, or the project has no kept play-test.                     |
| `1`       | A play-test fails, a file is not correct, or the folder is not a Wishem project. |
| `2`       | The command has a wrong option.                                                  |

With no kept play-test, or with no folder `product/tests`, the command prints `wishem: no kept play-test in <path>` and ends with exit code 0. In a folder that is not a project, it prints the line of "Start the workbench" and ends with exit code 1.

## Count the actions of a session

Each run of `wishem workbench` writes one session log: `<project>/.wishem/sessions/<session>.jsonl`. The session ID is the start time, for example `2026-12-11T09-14-02-118Z`. Each line is one JSON object with its time in UTC. The first line is `session-start`. Each other line is one action that you did.

| Kind           | What it counts                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------------- |
| `wish`         | A wish that you send to the agent.                                                                   |
| `undo`         | An undo of a wish.                                                                                   |
| `generation`   | The first result of a generator. The line holds the generator and the number of new images.          |
| `regeneration` | A later result of the same generator in the session, with its number of new images.                  |
| `import`       | An asset that you add to the product from the page.                                                  |
| `asset-change` | An asset of the product that changes. The line has `by`: who made the change (see below).            |
| `select`       | A generated image that you pick with the field of a generator.                                       |
| `picture`      | A new image in the bytes of an asset. The line has `by`, the hash, and the model (see below).        |
| `image-call`   | An image that the agent keeps with a tool in a wish: the wish, the tool, and the hash.               |
| `error`        | An error that the page shows (an alert, a red callout, a failed task, or the error text of a field). |

The field `by` of a change and of a picture names its source: `agent` (the agent in a wish, with the wish ID in `wish`), `script`, `task`, `page`, `storage` (a file in `assets/`), or `unknown`. A picture in the product that has the hash of a workbench asset has that asset in `from`. This shows a select step of a task.

The log holds no other change that the agent makes in a wish, and no change that the start makes before it prints `workbench at`. It holds no click that changes no state.

The page reports each error in each open tab. An error that two places of the page show, for example a failed task and its row in the list of problems, is two lines. Two tabs give two lines for one error. Use one tab when you count the errors.

Run this command in the project, or give the folder:

```bash
wishem actions
wishem actions my-game
wishem actions --session 2026-12-11T09-14-02-118Z
wishem actions --json
```

```
wishem: session 2026-12-11T09-14-02-118Z
file: /home/ana/invaders/.wishem/sessions/2026-12-11T09-14-02-118Z.jsonl
wish           3
generation     1   (2 images)
regeneration   2   (2 images)
import         1
asset-change   2
select         1
picture        3   (agent 1, task 2)
image-call     1
undo           1
error          2
wish wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73: 1 image call
time: 12m 31s (09:14:40 to 09:27:11 UTC)
errors:
  09:20:03 The wish failed. The agent ended with no answer.
  09:25:47 The asset is not added. The name image-3 is in use.
```

Without `--session`, the command reads the newest log. The time is from the first action to the last action. With no action it is `0s`. `--json` prints the same summary as one JSON object. A line of the log that is not correct is skipped, and the command prints `wishem: 1 line of the session log is not correct and is skipped` to stderr.

An error gives one line and exit code 1:

```
wishem: no session 2026-01-01T00-00-00-000Z in /home/ana/invaders/.wishem/sessions
```

| Exit code | Meaning                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------- |
| `0`       | The command printed a summary.                                                                 |
| `1`       | The folder is not a Wishem project, the project has no session log, or the session is unknown. |
| `2`       | The command has a wrong option.                                                                |

## Build your product

`wishem build` writes a folder and an archive that you can give to a player. A product with packages builds when the workbench installed its packages (see "Packages and a build"). Run it in the project:

```bash
wishem build --product product/model --product-scripts ./product/scripts \
  --product-views product/views/react --name my-game --out build/my-game
```

```
wishem: product /home/ana/games/my-game/product/model
wishem: product scripts ./product/scripts
wishem: views /home/ana/games/my-game/product/views/react
wishem: 4 component types, 1 entity
wishem: build at /home/ana/games/my-game/build/my-game
wishem: archive at /home/ana/games/my-game/build/my-game.tar.gz
```

The build holds `run.mjs`, `construct.mjs`, the model, the page, `NOTICE.txt`, and `THIRD-PARTY-NOTICES.txt`. `THIRD-PARTY-NOTICES.txt` names the third-party packages of the build, with the product packages that the scripts import, and holds their licences. The build holds no `node_modules` folder, and it runs with Node.js 24 and no install.

If the folder of the views holds no React view, the command prints `wishem: the folder <path> holds no React view`, writes no file, and ends with exit code 1. A new project has no view, so add a view first.

### Build from the page

The app bar of the workbench of a project shows the name of the project folder after the title, for example `wishem. / my-game`. The menu button `Project` is at the end of the bar, before `Reset title`. The menu has the item `Build`.

1. Select `Project`, then `Build`.
2. While the build runs, the bar shows `Building`, and `Build` is disabled. The stage keeps running.
3. At the end, a line under the bar shows `Built: build/my-game`.

The build writes the same files as the command above, with `--name my-game --out build/my-game --replace`, in the project folder: the folder `build/my-game` and the archive `build/my-game.tar.gz`. A second build replaces the first build with the same checks as `--replace` (see "Build again"). A folder `build/my-game` that is not a Wishem build stops the build, and the folder does not change.

When the build fails, an alert under the bar shows `The build failed.` and the lines of the failure. They are the lines that the command prints, with the project folder removed. Example:

```
The build failed.
wishem: the product scripts product/scripts cannot be loaded: boom
```

The next build hides the line of the last result. A workbench that stops during a build shows `wishem: the workbench stopped during the build. Build again.` after the next start.

### Build again

A second build to the same `--out` stops when `build/my-game` is not empty or `build/my-game.tar.gz` exists. The command changes no file, prints `wishem: <path> exists. Add --replace to replace an earlier build, or select another --out.`, and ends with exit code 1.

Add `--replace` to replace the earlier build:

```bash
wishem build --product product/model --product-scripts ./product/scripts \
  --product-views product/views/react --name my-game --out build/my-game --replace
```

The command builds in the new folder `build/my-game.building`. When all steps pass, it moves the earlier build aside, moves the new build to `build/my-game`, and removes the earlier build. A build that fails in a check, in a bundle, in the load check, or in the export of the Godot pack removes `build/my-game.building` and keeps the earlier build in place, unchanged. A stop of the command (for example Ctrl+C) can leave `build/my-game.building`. The next build removes it. A stop in the swap can leave the earlier build at `build/my-game.earlier`. The next build moves it back to `build/my-game` before it does anything else. A build without `--replace` then stops with `wishem: <path> exists`. The command removes `build/my-game.building` and `build/my-game.earlier` only when it made them. For a folder or an archive of yours at one of these names, it prints `wishem: <path> exists, so the build cannot use it. Select another --out.`, changes no file, and ends with exit code 1. The command refuses an input folder that is `build/my-game.building` or `build/my-game.earlier`.

When a rename fails, the command moves the earlier build back, removes the new build, prints `wishem: the build did not replace <path>: <reason>` and `wishem: the earlier build is in place`, and ends with exit code 1. When the command cannot move the earlier build back, it prints `wishem: the earlier build is at <path>`. Rename that path to the `--out` folder.

`--replace` removes a folder only when it is empty or holds `product.json` and `run.mjs`. For a different folder, the command changes no file, prints `wishem: <path> is not a Wishem build, so --replace does not remove it`, and ends with exit code 1. The command follows no link in the folder when it removes files. `--replace` also removes each file that you added to the folder. The command refuses `--replace` when an input folder (the model, the scripts, or the views) is in the `--out` folder.

With or without `--replace`, the command refuses a build when `--out` is a link, and when `--out` is in an input folder. For `--out` in an input folder, the command prints `wishem: <out> is in <input>, so a build cannot write it. Select another --out.`, changes no file, and ends with exit code 1.

## Run a build

A player needs Node.js 24 and no other tool. Extract the archive and run the build:

```bash
tar -xzf my-game.tar.gz
cd my-game
node run.mjs
```

```
wishem: product my-game
wishem: 4 component types, 1 entity
wishem: the game waits for Start on the page
wishem: page at http://127.0.0.1:4770/
wishem: link at ws://127.0.0.1:4770/link
```

Open the address after `page at` in a web browser. Press Ctrl+C to stop the build.

### How a built game starts

A build with a page waits for the player. The time does not run, and the terminal shows the line `wishem: the game waits for Start on the page`. The page shows the first picture of the game and a button `Start`. Press `Start`, or press Enter or Space. The button has the focus when the page opens. The cover goes away, and the game runs. The game gets no key and no click until it runs.

If a script fails while the game runs, the game pauses and the page shows no cover. The page shows the text `The game stopped because a script failed. See the terminal of run.mjs.` Read the failure in the terminal of `run.mjs`. In the game window of a Windows export, the text is `The game stopped because a script failed. See the log: <path of game.log>`. If the start is refused, the page shows `The game did not start: <message>`, and you can press the button again.

A build with no page, and a run with `--godot`, start at once when you do not give `--paused`. They print no start line.

### The options of `run.mjs`

| Option                                    | Effect                                                                                                                                       |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `--port <number>`                         | Listen on this port. The default is 4770. Use `0` to let the system select a port.                                                           |
| `--paused`                                | Start with the time stopped. A build with a page prints both start lines, and the player starts the time with `Start`.                       |
| `--godot <path> [-- <godot argument>...]` | Start the Godot application of the build with the Godot program at `<path>`. Each argument after `--` goes to Godot. See "Build with Godot". |

### While the game runs

- **Reload.** When the only page reloads, the game pauses and the new page shows `Resume`. Press `Resume` to go on from the same state. If the new page links before the old page closes, the game does not pause.
- **Two tabs.** Both tabs show the same game. A `Start` in one tab removes the cover in the other tab. The game pauses when the last tab closes.
- **Close.** When the last page closes, the game pauses. A new page shows `Resume`.
- **Game over.** A game over is a state of your product. Wishem has no concept of it. To give a new start after a game over, make a wish for it, for example: `After a game over, a click starts a new game.` Without such a wish, stop `run.mjs` with Ctrl+C and run it again.
- **A game with no end.** `Start` starts it. It runs while a page is open and pauses when the last page closes.

## Build with Godot

A Godot build needs Docker. Put the Godot views of your product in a folder, for example `product/views/godot`, and add `--godot-views`:

```bash
wishem build --product product/model --product-scripts ./product/scripts \
  --godot-views product/views/godot --name my-game-godot --out build/my-game-godot
```

The last lines are:

```
wishem: Godot pack at /home/ana/games/my-game/build/my-game-godot/godot/product.pck
wishem: build at /home/ana/games/my-game/build/my-game-godot
wishem: archive at /home/ana/games/my-game/build/my-game-godot.tar.gz
```

The first Godot build makes a Docker image, so it takes more time. If Docker does not run, the command stops with a message and writes no pack.

## Export to Windows

A Windows export is one zip file that a player extracts and starts on Windows 10 or 11 (64-bit). The player needs no Node.js and no other installation. The export needs a build with a page, so give `--product-views` to the build. A build with only Godot views cannot be exported.

### Export from the page

1. Select `Project`, then `Export to Windows`.
2. While the export runs, the bar shows `Exporting` and the step: `Building the game`, `Getting Electron`, or `Writing the zip`. `Export to Windows` is disabled. The stage keeps running.
3. At the end, a line under the bar shows `Exported: build/my-game-windows.zip`. Select `Download` to save the file.

The export builds your product again in a temporary folder, so it does not change `build/my-game`. It replaces an earlier `build/my-game-windows.zip`. When the export fails, an alert under the bar shows `The export failed.` and the lines of the failure, and the earlier zip stays.

### Export from the terminal

Build the product, then export the build. Run the two commands in the project:

```bash
wishem build --product product/model --product-scripts ./product/scripts \
  --product-views product/views/react --name my-game --out build/my-game --replace
wishem export --build build/my-game --out build/my-game-windows.zip
```

The last lines are:

```
wishem: getting Electron 45.7.0
wishem: writing the zip
wishem: Windows export at build/my-game-windows.zip
```

The path `--out` must end with `.zip`. A second export to the same file stops with `wishem: build/my-game-windows.zip exists; use --replace`. Add `--replace` to replace the file.

The name of the game is the `--name` of the build. The export stops when Windows cannot use the name as a file name.

### The first download

The export puts your build into a copy of Electron 45.7.0 for Windows. The first export downloads Electron from GitHub, about 159 MB. The download stays in a cache of your user, and the next export uses it: `$XDG_CACHE_HOME/wishem/electron` or `~/.cache/wishem/electron` on Linux and macOS, and `%LOCALAPPDATA%\wishem\electron` on Windows. To use a different folder, set `WISHEM_ELECTRON_CACHE` to an absolute path. The zip of your game is about 162 MB.

### Give the game to a player

1. Send the zip to the player.
2. The player extracts the whole zip, then starts `my-game.exe` in the folder `my-game`.
3. The application has no signature, so Windows SmartScreen can show "Windows protected your PC". The player selects "More info", then "Run anyway".

One window with the name of the game opens. A second start brings that window to the front. A close of the window stops the game.

When the game does not start, or stops because of a fault, the player sends you the file `game.log`. It is at `%APPDATA%\my-game\logs\game.log`, and each start replaces it. The page of a game with a failed script also shows the path of the file.

The zip holds no secret. A task of your game that declares a secret reads it from the secret store of the player: `%APPDATA%\wishem\secrets.json` (see "Secrets"). The game has no panel to set a secret.

## Install a new version

Find the newest release `@thrashplay/wishem@<version>` in the [list of the releases](https://github.com/twin-digital/opus/releases?q=%40thrashplay%2Fwishem%40). Run the install command again with that version in the two places of the address: `%40thrashplay%2Fwishem%40<version>` and `wishem-workbench-<version>.tgz`. npm replaces the old workbench.

## Remove

Run this command:

```bash
npm uninstall --global @thrashplay/wishem
```

After the removal, the `wishem` command does not exist. If you installed with `--prefix <folder>`, add the same `--prefix <folder>` to the command.
