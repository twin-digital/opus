---
issue: https://github.com/twin-digital/opus/issues/970
milestone: https://github.com/twin-digital/opus/milestone/30
---

# Proposal

## Why

A product script of a project can import a package of `product/` (#968). `wishem build` refuses such a product: its `product/package.json` has `dependencies`, and the build cannot hold packages (ruling R11 of #968). The brief #967 (**Agreed**) says that the product build bundles the `dependencies` of `product/`, holds no package of `workbench/`, and runs on Node.js 24 with no install. Question 4 of #967 (the bundler, and a clear error for a package that the product construct cannot run) is open.

## What Changes

- `wishem build` puts the code of each product package that a product script imports into `construct.mjs`. The bundler is the Vite (Rolldown) build that makes `construct.mjs` today. The build holds no `node_modules` folder. A player runs it with Node.js 24 or later and no install.
- The refusal of a product with `dependencies` (#968) is removed.
- A dependency of `product/package.json` with no `product/node_modules/<name>` stops the build with a line that tells the designer to start the workbench.
- The code of the project that the bundle reads (the product scripts and the product packages) can import only Node.js modules, files of its own folder, and the files of the product packages. An import with a query (for example `?raw`) or of a different file stops the build. The module check also refuses a file below `product/`, `workbench/`, or `.pnpm` outside these folders, and a package of `workbench/` only. A link of the product packages out of the project stops the build.
- A package that the product construct cannot run stops the build with one line: `wishem: the package <name> <version> cannot run in the product construct: <reason>`. The build finds it in the check of the scripts, in the bundle, and in a load check of `construct.mjs` (`node construct.mjs --check`, with the flags of `run.mjs`).
- The page bundle refuses each module of a product package with a line that names the package and the view, and refuses a module outside the project and outside Wishem. A view that uses a product package is a non-goal of this change.
- `construct.mjs --check` is a diagnostic, not a security boundary: a package can detect it. The permission model of `run.mjs` is the boundary.
- Question 4 of #967 is decided and recorded in the architecture document.
- The designer guide, `concepts.md`, the architecture document, and the READMEs describe the packages in a build.

## Non-goals

A build with no Node.js (#962). A package with an install script or a native module (#967). A view that uses a product package: the page bundle refuses it. An install by `wishem build`. The read paths of the script processes (#1199).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/distribution/product-build`: new requirements: the build holds the product packages that the scripts import and only these, the notices, the run with Node.js 24, the not-installed check, the closure of the product packages, the guard of the imports, the page bundle with no product package, the module check of the project, the link stop, the package line, and the load check.
- `wishem/distribution/project-packages`: the requirement "A build of a product with packages stops" is removed.
- `wishem/distribution/product-process`: `construct.mjs --check` loads the scripts and ends.
- `wishem/scripts/script-contract`: a load error gives the folder of the package whose code failed (`packageFolderOf`).
- `wishem/workbench/construct-manager`: `checkProductScripts` gives that folder.
- `wishem/architecture/diagrams`: the container diagram shows two new relationships of the Wishem command process.

## Impact

- Code: `product-build` (`buildProduct`, `runConfig`, the module check, `construct.ts`), `scripts` (the closure of the product packages, the package folder of a load error), `construct-manager` (`checkProductScripts`), `workbench-archive` (fixtures and a guide test).
- Documents: `docs/designer-guide.md`, `docs/concepts.md`, `docs/architecture/README.md` and `render.mjs`, the READMEs of the changed packages, `nodejs/wishem/CLAUDE.md`.
- No new package and no new dependency between packages.
