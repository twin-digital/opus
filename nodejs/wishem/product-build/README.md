# @thrashplay/wishem-product-build

The product build of Wishem. This package holds the product process: the program that an end user runs with `node run.mjs` in a product build.

## The product process

The product process reads `product.json` and `model/` of the build folder. It starts the product construct (a hub, a clock, and the link at `/link`). It serves the files of `page/` on the same port. It listens only on `127.0.0.1`.

```
$ node run.mjs
wishem: product sample-product
wishem: 2 component types, 1 entity
wishem: page at http://127.0.0.1:4770/
wishem: link at ws://127.0.0.1:4770/link
```

| Option            | Effect                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------- |
| `--port <number>` | Listen on this port. Default 4770. Use `0` to let the system select a port.             |
| `--paused`        | Start with the time stopped.                                                            |
| `--godot <path>`  | Start the Godot application with `godot/product.pck`. Arguments after `--` go to Godot. |

`SIGINT` and `SIGTERM` stop the process with exit code 0. A port in use gives exit code 1. A build with no Godot application refuses `--godot` with exit code 2.

## The product page

The product page is a React application. The product process serves its files from `page/` of the build. The page opens one link at `/link` of its own address, with one output subsystem and one input subsystem. It draws the part `store` with the React renderer and the React views of the product. It gives the views the input port.

| State      | Status text                      |
| ---------- | -------------------------------- |
| Connecting | `Connecting`                     |
| Linked     | No text                          |
| No link    | `No link. The page tries again.` |

After a loss of the link, the page keeps the last picture and opens the link again. The page holds no hub.

`pageConfig(views, outDir)` (`src/build/page-config.ts`) gives the Vite settings that build the page. It gives the virtual module `virtual:wishem-product-views`. That module holds the views table of each sidecar of the kind `react` in the folder `views`, with its view file, and no test file. A folder with no React view stops the build with `wishem: the folder <folder> holds no React view`. The build writes no source map.

## Code

- `src/run/product-process.ts`: `startProductProcess`.
- `src/run/static-files.ts`: the handler of the files of the page.
- `src/run/product-code.ts`: the behaviors of the product. The builder replaces this module.
- `src/run/main.ts`: the entry of `run.mjs`.
- `src/page/`: the product page (`ProductPage`, `main.tsx`, `index.html`).
- `src/build/page-config.ts`: `pageConfig`.
