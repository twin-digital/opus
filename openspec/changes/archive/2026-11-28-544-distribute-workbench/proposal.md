---
issue: https://github.com/twin-digital/opus/issues/544
milestone: https://github.com/twin-digital/opus/milestone/20
---

# Proposal

## Why

The workbench runs only from a checkout of the repository, with pnpm and a build of each package. A designer who has no checkout cannot make a product. Issue #544 asks for an archive of the workbench that a designer installs with one command, a command that makes a new project with an empty product, and a document that tells the designer how to install and start the workbench. It is the last change of the milestone `[WSH] A6 Distribution` before the plan of the CI release (#550).

## The rules that the change obeys

- Rule R21 (**Agreed**, owner, 2026-11-27): the hub of each construct runs in a Node.js process, and each renderer reaches it through the link. The installed workbench keeps this rule. The hub of the workbench is in the workbench process, each product construct is in a product construct process, and the page reaches each hub through a link.
- Decisions of #545 (**Agreed**, owner, 2026-11-27): Wishem has no licence, and each archive has the notice "All rights reserved". A release is a GitHub prerelease that the lead agent makes by hand with `gh release create`. Each npm package of Wishem stays private, and nothing is published to npm.

## What Changes

- A new private package `@thrashplay/wishem-workbench-archive`. It holds the archive writer, the `wishem` command of the installed workbench (the launcher), and the commands `wishem new` and `wishem workbench`.
- The archive writer writes the **workbench archive** `wishem-workbench-<version>.tgz`. The archive holds each Wishem package that the workbench uses at run time (with `dist/` and `src/`), the notices, and the guide for the designer. It holds no third-party package.
- The designer installs the workbench with one command: `npm install --global <URL of the archive>`. npm gets the third-party packages from the npm registry for the computer of the designer. No package is published to npm.
- `wishem new <folder>` makes a new project: the model folder of the workbench, an empty product (a product model folder with no component type and no entity, an empty folder of React views, and product code with no behavior), and a `README.txt` with the next commands.
- `wishem workbench [<folder>]` starts the workbench for a project: the workbench construct, the page server, and the product constructs, as the `start` script of `workbench-app` does in a checkout.
- `wishem start` and `wishem build` of the installed workbench are the commands of `@thrashplay/wishem-command`. A designer builds a product of a project with `wishem build`, with no checkout.
- The builder of a product build works from an installed workbench. A Wishem package in `node_modules` is not a third-party package in `THIRD-PARTY-NOTICES.txt`.
- The `start` script of `workbench-app` gets a function `runWorkbench` that the launcher calls, and two options for an installed workbench: the cache folder of Vite and the folders that the page server can serve.
- A new guide for the designer, `nodejs/wishem/docs/designer-guide.md`: how to install, start, use, build, and remove the workbench. The archive holds a copy.
- A release of the workbench as a GitHub prerelease `wishem-workbench-v0.1.0`, made by the lead agent by hand after the merge.

## Capabilities

### New Capabilities

- `wishem/distribution/workbench-archive`: the archive writer, the content of the workbench archive, its notices, the install with one command, and the `wishem` command of the installed workbench.
- `wishem/distribution/project`: the commands `wishem new` and `wishem workbench`, the layout of a new project, and the empty product.

### Modified Capabilities

- `wishem/distribution/product-build`: `wishem build` works from an installed workbench, and a Wishem package is never a third-party package in the notices.
- `wishem/architecture/diagrams`: the system context diagram shows the two outside systems of the install, and the container diagram shows the archive writer, the workbench archive, and the start of the workbench process by `wishem workbench`.

## Impact

- New package `nodejs/wishem/workbench-archive` (private), with a `test:ui` entry in `turbo.json`.
- `workbench-app`: `runWorkbench`, the options `cacheDir` and `serveFolders`, and the packages that the start script and its Vite configuration load at run time move to `dependencies`.
- `product-build`: `writeNotices` takes the text of the notice, and it skips each Wishem package.
- `docs/architecture/` (document, `render.mjs`, SVG files), `docs/concepts.md` (Distribution), `docs/glossary.md`, `docs/README.md`, the new `docs/designer-guide.md`, `CLAUDE.md` of Wishem, and the READMEs of the changed packages.
- Overlaps: #550 gets the exact commands of the archive writer, the archive name, the tag form `wishem-workbench-v<version>`, and the release steps.
- Not changed: no npm package becomes public, and no package is published to npm. No file in `.github/workflows/` changes. The `wishem` command of `@thrashplay/wishem-command` does not change.
