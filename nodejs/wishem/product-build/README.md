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

## Code

- `src/run/product-process.ts`: `startProductProcess`.
- `src/run/static-files.ts`: the handler of the files of the page.
- `src/run/product-code.ts`: the behaviors of the product. The builder replaces this module.
- `src/run/main.ts`: the entry of `run.mjs`.
