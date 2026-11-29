# @thrashplay/wishem-product-build

The product build of Wishem. The builder reads `src/` of its own package, so it runs from a checkout of the repository and from an installed workbench. This package holds the product process (the program that an end user runs with `node run.mjs` in a product build), the product page, and the builder that `wishem build` calls.

## The product process

The product process reads `product.json` and `model/` of the build folder. It starts the product construct (a hub with the parts `time`, `update`, and `store`, the scripts of the build, a clock, and the link at `/link`). It serves the files of `page/` on the same port. It listens only on `127.0.0.1`.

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

When a handler of a script throws, the process writes `wishem: the script <name> failed at the event <event>: <message>`, the time pauses, and the link stays up.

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

## The builder

`buildProduct(options)` (`src/build/build-product.ts`) writes the product build and its archive. It checks the output paths, the model, the product scripts (`checkProductScripts`), and the views before it writes a file. It then makes two bundles with Vite and writes the other files. It rejects with a `BuildError`. Its `reason` is one of `exists`, `model`, `product-scripts`, `views`, `workbench-module`, `notice`, and `godot`. Its `lines` hold the lines for the terminal.

| File                      | Content                                                                     |
| ------------------------- | --------------------------------------------------------------------------- |
| `run.mjs`                 | The product process in one file, with each dependency and the scripts.      |
| `model/`                  | A copy of the model folder.                                                 |
| `product.json`            | `name`, `stepMs`, `page`, and `godot`.                                      |
| `README.txt`              | How to run the build (`src/build/readme.txt`).                              |
| `NOTICE.txt`              | The notice of the build, with the line `All rights reserved.`.              |
| `THIRD-PARTY-NOTICES.txt` | The name, the version, and the licence text of each third-party package.    |
| `page/`                   | The product page, with `--product-views`.                                   |
| `godot/product.pck`       | The Godot pack, with `--godot-views`. `exportGodotPack` makes it in Docker. |

- The page bundle uses `pageConfig`. The bundle of `run.mjs` uses `runConfig` (`src/build/run-config.ts`), an SSR build of `src/run/main.ts` with `ssr.noExternal: true`. The module `virtual:wishem-product-scripts` replaces `src/run/product-scripts.ts` with the code file and the sidecar of each script of `--product-scripts`, or with an empty list. `main.ts` checks them with `checkScripts`.
- `findWorkbenchModule` (`src/build/module-check.ts`) checks the modules of both bundles. A module of `workbench`, `workbench-app`, `command`, `vite`, or of `construct-manager` other than `product-construct.ts` and `ids.ts` refuses the build before the archive.
- `writeNotices` (`src/build/notices.ts`) reads the licence file of each third-party package. A package with no licence file stops the build. A package with a name that starts with `@thrashplay/wishem-` is not a third party and gets no entry. The option `notice` of `NoticeOptions` gives the text of `NOTICE.txt`. The default is the notice of a product build.
- `writeArchive` (`src/build/archive.ts`) writes the `.tar.gz` archive with the folder under its own name. `tar` extracts it on Linux, macOS, and Windows 10 or later.

## Tests of the test guide

`pnpm test:ui` runs the tests that do the steps of the test guide with real processes. It needs Docker.

| File                        | Runner        | Steps of the guide                                                                              |
| --------------------------- | ------------- | ----------------------------------------------------------------------------------------------- |
| `tests/build.guide.test.ts` | `node --test` | 1, 2, 3, 5, 6, 7, 8, 9, 12: the real `wishem build` command and `node run.mjs`                  |
| `tests/page.ui.test.ts`     | Playwright    | 4, 6, 7: the page of the extracted build in the browser container (`scripts/browser-server.ts`) |
| `tests/godot.ui.test.ts`    | `node --test` | 10, 11: the build with the Godot pack, run in a container of the Godot image                    |

- Each test uses port 0, or the port of its own run. No fixed port is in use.
- Each test builds the sample product once, extracts the archive in a folder outside the repository, and removes each process group and each container of its own run.
- `scripts/run-in-godot-image.ts <archive> [--paused]` extracts a build in a container of the Godot image and runs `node run.mjs --godot godot` with a virtual display. Run it with `node scripts/run-in-godot-image.ts <archive>`: `pnpm run-in-godot-image` ends by the signal on Ctrl+C, and the shell shows 130. Ctrl+C before the line `connected (link 1)` does nothing.

## Release steps

A release of a product build is a GitHub prerelease. The lead agent makes it by hand with `gh release create` after the merge. No file in `.github/workflows/` makes it. The steps:

1. Check out `main`, and run `pnpm install` and `pnpm build`.
2. Build the sample product with the page and the Godot pack. Docker must run.

   ```
   pnpm --filter @thrashplay/wishem-workbench exec wishem build \
     --product "$PWD/nodejs/wishem/sample-product/model" \
     --product-scripts "$PWD/nodejs/wishem/sample-product/scripts" \
     --product-views "$PWD/nodejs/wishem/sample-product/views/react" \
     --godot-views "$PWD/nodejs/wishem/renderer-godot/godot/views" \
     --name sample-product --step-ms 500 --out /tmp/w/sample-product
   ```

3. Extract the archive in an empty folder outside the repository, and run `node run.mjs --port 0`. Make sure that the page opens.
4. Make the prerelease with the archive as its file:

   ```
   gh release create wishem-sample-product-v0.1.0 --prerelease --title "Wishem sample product 0.1.0" /tmp/w/sample-product.tar.gz
   ```

Each archive has the notice "All rights reserved." Wishem has no licence. Each npm package of Wishem stays private, and nothing is published to npm. A CI workflow that makes the release is a plan only (#550).

## Code

- `src/run/product-process.ts`: `startProductProcess`.
- `src/run/static-files.ts`: the handler of the files of the page.
- `src/run/product-scripts.ts`: the sources of the product scripts. The builder replaces this module.
- `src/run/main.ts`: the entry of `run.mjs`.
- `src/page/`: the product page (`ProductPage`, `main.tsx`, `index.html`).
- `src/build/page-config.ts`: `pageConfig`.
- `src/build/build-product.ts`: `buildProduct` and `BuildError`.
- `src/build/run-config.ts`, `module-check.ts`, `notices.ts`, `archive.ts`: the bundle of `run.mjs`, the check of the workbench modules, the notices, and the archive.
