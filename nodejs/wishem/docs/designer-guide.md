# Wishem workbench: guide for the designer

This guide shows how to install the Wishem workbench, how to make a project and start the workbench, how to get a new version, and how to remove it.

## What you need

- Node.js 24 with npm. The `wishem` command stops with a message on a different major version of Node.js.
- A network connection for the install. npm gets the third-party packages from the npm registry.

You do not need a checkout of the repository or pnpm.

## Install

Run this command:

```bash
npm install --global https://github.com/twin-digital/opus/releases/download/wishem-workbench-v0.1.0/wishem-workbench-0.1.0.tgz
```

npm installs the workbench and the `wishem` command. Run `wishem` with no argument to see the usage lines.

If npm stops with `EACCES`, the global folder of npm is not writable. Use one of these two methods:

- Install Node.js with a version manager, or with the installer of Node.js for Windows or macOS. The global folder is then writable and the command needs no `sudo`.
- Add `--prefix <folder>` to the command. Add `<folder>/bin` to your path.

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
  .gitignore                  .wishem/ and build/
  workbench/model/            a copy of the model of the workbench
  product/model/definitions/  the component types of your product (empty)
  product/model/state.json    the entities of your product (none)
  product/views/react/        the React views of your product (empty)
  product/behaviors.mjs       the product code: export const behaviors = []
```

The project needs no `npm install`. The workbench writes the title and the other settings of the workbench to `workbench/model/`. It writes its cache to `.wishem/`.

## Start the workbench

Go into the project and run this command:

```bash
cd my-game
wishem workbench
```

```
wishem: model /home/ana/games/my-game/workbench/model
wishem: product /home/ana/games/my-game/product/model
wishem: product code /home/ana/games/my-game/product/behaviors.mjs
wishem: product views /home/ana/games/my-game/product/views/react
wishem: link at ws://127.0.0.1:4747/link
wishem: workbench at http://127.0.0.1:5173/
```

Open the address after `workbench at` in a web browser. Press Ctrl+C to stop the workbench.

Use `--port <number>` and `--hub-port <number>` to select other ports (default 5173 and 4747). You can give the folder of the project: `wishem workbench my-game`. In a folder that is not a project, the command prints a line like this, starts no process, and ends with exit code 1:

```
wishem: /home/ana/games is not a Wishem project: workbench/model does not exist. Make one with: wishem new <folder>
```

## What you see

The app bar shows the title `Wishem`. Select the title to change it. The new title stays after you stop and start the workbench. The product panel lists the entities of your product. A new project has none. The run area has the run controls. The stage shows the views of your product.

## Where each part of your product goes

| Part                          | Place                                                                       |
| ----------------------------- | --------------------------------------------------------------------------- |
| Component types               | `product/model/definitions/*.json`                                          |
| Entities                      | `product/model/state.json`                                                  |
| Behaviors (product code)      | `product/behaviors.mjs`, with the export `behaviors`                        |
| React views and their sidecar | `product/views/react/<Name>.tsx` and `product/views/react/<Name>.view.json` |

You can add these files while the workbench runs. The product panel and the list of views change with no restart. The product code loads when a product construct starts, so stop and start the construct after a change.

A view of a project has no generated types for its props (issue #733). Write the types of the props by hand.

## Install a new version

Run the install command again with the address of the new archive. npm replaces the old workbench.

## Remove

Run this command:

```bash
npm uninstall --global @thrashplay/wishem
```

After the removal, the `wishem` command does not exist. If you installed with `--prefix <folder>`, add the same `--prefix <folder>` to the command.
