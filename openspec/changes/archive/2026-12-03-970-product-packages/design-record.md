# Design record

Text that no implementer needs: the probes, the alternatives, and the reasons.

## Probes

The planner ran Vite 8.3.4 (the version of `product-build` on `main` at b804b201) with Node.js 26.13.1 on 2026-12-03, in a folder from `mktemp -d`, with a pnpm layout made by hand (`node_modules/.pnpm/<name>@1.0.0/node_modules/<name>` and links from `product/node_modules`). The configuration was the one of `runConfig` for `construct.mjs`, with the root in the probe folder. The scripts are in `.superpowers/970-probe*.mjs` of the plan worktree. No probe called a registry.

| Probe                                                                           | Result                                                                                                                                                                                               |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A script imports `noise` (ESM)                                                  | The bundle holds the code of `.pnpm/noise@1.0.0/node_modules/noise/index.js`; a region names it                                                                                                      |
| A script imports a CommonJS package that requires `node:path`                   | The bundle works; Rolldown adds `createRequire(import.meta.url)` and moves the code into the region of the runtime                                                                                   |
| A package imports `<root>/product/model/state.json?raw`                         | The bundle holds the text of `state.json`                                                                                                                                                            |
| The same with a plugin `resolveId` (`enforce: 'pre'`) that refuses a query      | The plugin sees the importer in `.pnpm` and the specifier; `this.error` stops the build                                                                                                              |
| A package with only `exports.browser`                                           | The build fails: `[rolldown:vite-resolve] plugin ... threw an error` and, after `Caused by:`, `"." is not exported under the conditions [...] from package <root>/product/node_modules/browser-only` |
| A package that reads `./data.txt` at the load (`new URL(..., import.meta.url)`) | The bundle works; its code is in the region of the script; `node --permission --allow-fs-read=<out>` fails with `ENOENT` at `construct.mjs:4:9`                                                      |
| The same with `sourcemap: 'hidden'`                                             | `construct.mjs.map` exists, `construct.mjs` has no `sourceMappingURL`; `SourceMap.findOrigin(4, 9)` gives `../../node_modules/.pnpm/selfread@1.0.0/node_modules/selfread/index.js`                   |
| A CommonJS package with `exports.f = () => require('./x.node')`                 | The build fails: `[PARSE_ERROR] Invalid Character` with the path `../../../../../<probe>/node_modules/.pnpm/native@1.0.0/node_modules/native/x.node` (relative to the root of Vite)                  |
| A package with `module: 'missing.mjs'` and a `main` that exists                 | The build works (Vite falls back to `main`)                                                                                                                                                          |
| A package with `exports: { source: './missing.ts', default: './index.js' }`     | The build works (Vite falls back)                                                                                                                                                                    |

## Alternatives

- **A `node_modules` folder in the build (for example `pnpm deploy`).** Rejected. The construct process then needs read paths into the packages, the links of pnpm must be copied, and the build has files that no script uses. A bundle keeps one read path and tree shaking.
- **esbuild or Rollup for the packages.** Rejected. Vite (Rolldown) already makes `construct.mjs`. A second bundler gives a second resolution and a second set of errors.
- **`wishem build` runs an install first.** Rejected for this change. The command of the checkout has no pnpm, the launcher would need the network, and the build should hold what the workbench ran. To change later: call `installPackages` in the launcher before `build`.
- **A check of the lockfile (`pnpm-lock.yaml` against `node_modules/.pnpm/lock.yaml`) in place of D3.** Rejected for now: it needs a YAML parser. D3 finds a missing package. A changed version is what the workbench runs.
- **Map a load error with the `//#region` comments.** Rejected: the probe showed that Rolldown moves package code into the region of a different module.
- **The resolve guard only, with no module check.** Rejected: the module check also covers the page bundle and a file that a plugin adds with no import.
- **The module check only, with no guard.** Rejected: a file outside the project (for example in the home folder) has no rule in the module list, because Wishem modules are also outside the project.
- **Refuse each virtual module (`\0`) of a project import.** Rejected: no virtual module of the build reads a file that the designer gives. A bundler helper must not stop a build.
- **No load check: the check of the scripts is enough.** Rejected: the probe of `selfread` loads in the workbench and fails in the build.
- **Name the package in the message of the loader (the workbench also shows it).** Not done: it changes the text of the spec `wishem/scripts/script-contract` for each load error. The field `packageFolder` keeps the text. A later change can show it in the workbench.

## Decisions that a user sees

Each decision is easy to change later, so none meets condition 3 of "When to ask the owner". The lead agent decided each one:

- The bundler is Vite (Rolldown) (D1).
- `wishem build` does not install; a missing package stops it with a line (D3).
- A product package with no licence file stops the build, as each third-party package of a bundle does today (`notices.ts`).
- An import of a package with a query or out of its package stops the build (D4).
- The build runs the top-level code of the product packages once more, in the load check, under the permission model (D6).
- `construct.mjs` has the option `--check`, which a player can run.

## Risks

- A package that uses an API of a later Node.js passes the load check with the Node.js of the designer and fails with Node.js 24 at the run. The bundle target is `node24`, which changes only the syntax.
- A package whose condition `source` names a file with a different meaning than `import` gets the file of `source`. The probe showed a fallback for a missing file.
- The load check finds mistakes, not hostile code. A package can read `--check` in `process.argv`, skip its failure in the check, and fail at the run. `--check` is not a security boundary. The permission model of `run.mjs` is the boundary. A player who runs `node construct.mjs --check` directly runs it with no permission model, as `node construct.mjs` does. The designer guide names `run.mjs` as the way to run a build.
- The page bundle refuses a product package. Review probe: a view that imports a package with `?raw` of an outside file put the text into `page/assets` before the view guard.
- A failure that comes only when a handler runs (for example a browser API in a handler) is a fault of the script at the run: the construct process pauses and prints the line of the fault.

## Reconciliation with the brief

- #967 (**Agreed**): "The product build bundles the `dependencies` of `product/`. It holds no package of `workbench/`." The build bundles the dependencies that a script imports (the scope of #970), and the module check refuses a package of `workbench/` only.
- #967 question 4 is closed by D1, D6, and D7.
- Ruling R11 of #968 (the refusal) is removed, with its spec requirement and its text in `designer-guide.md` and `concepts.md`.
