# Design record

Text that no implementer needs: the probes, the alternatives, and the reasons.

## Probes

The planner ran pnpm 11.25.0 (`bin/pnpm.mjs` of the npm package `pnpm`) with Node.js 26.13.1, on a two-package workspace in `.superpowers/probe/` of its worktree, with `file:` folder packages, a store in the probe folder, and the registry `http://127.0.0.1:9/`, on 2026-12-03.

| Probe                                                                                                                      | Result                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Install with a package that has `postinstall`, no settings                                                                 | exit 1, `[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: withscript-fixture@file:../pkgs/withscript`; pnpm wrote `allowBuilds: { withscript-fixture@file:../pkgs/withscript: set this to true or false }` into `pnpm-workspace.yaml`; the script did not run |
| `onlyBuiltDependencies: []`                                                                                                | ignored by pnpm 11; the same exit 1                                                                                                                                                                                                                           |
| `allowBuilds: {}` and `strictDepBuilds: false`                                                                             | exit 0 with a warning box; pnpm still wrote the undecided entry                                                                                                                                                                                               |
| `--ignore-scripts` with `allowBuilds: { withscript-fixture: true }`                                                        | exit 0, no script ran, the file did not change, no warning                                                                                                                                                                                                    |
| No root `package.json`                                                                                                     | exit 0; the lockfile has the importers `product` and `workbench`                                                                                                                                                                                              |
| Empty project                                                                                                              | `Already up to date`, 0.5 s, the lockfile has `product: {}`                                                                                                                                                                                                   |
| `pnpm_config_registry` / `npm_config_registry` / `.npmrc` `registry=`                                                      | read / ignored / read                                                                                                                                                                                                                                         |
| A registry package with the registry unreachable, default options                                                          | two retries (10 s, 60 s), then `[ERR_PNPM_META_FETCH_FAIL] GET http://127.0.0.1:9/is-odd: fetch failed` and `This error happened while installing a direct dependency of <root>/product`, exit 1                                                              |
| The same with `--prefer-offline --fetch-retries=1 --fetch-retry-mintimeout=1000 --fetch-retry-maxtimeout=1000`             | the same error in 1.6 s                                                                                                                                                                                                                                       |
| `CI=true` with a changed `package.json`, `--no-frozen-lockfile`, a different store, `--config.confirm-modules-purge=false` | exit 0, pnpm linked again with no prompt                                                                                                                                                                                                                      |
| `node --permission --allow-fs-read=<product/scripts> --allow-fs-read=<product/node_modules>`, import of a product package  | `ERR_ACCESS_DENIED` (Node.js reads the real path in `.pnpm`)                                                                                                                                                                                                  |
| The same plus the slot folder in `.pnpm`                                                                                   | the import works                                                                                                                                                                                                                                              |
| A product script that imports a workbench package (no permission model)                                                    | `ERR_MODULE_NOT_FOUND`                                                                                                                                                                                                                                        |

Facts from the code of pnpm 11.25.0 (`dist/pnpm.mjs`): `minimum-release-age` has the default `24 * 60` minutes; with a `packageManager` or `devEngines.packageManager` field, `pmOnFail` defaults to `download`; `handleIgnoredBuilds` writes the undecided entries unless the workspace is ignored. The npm package `pnpm` has the license MIT, no `dependencies`, no install script, `engines.node` `>=22.13`, and `exports` `{ ".": "./package.json" }`, about 22 MB unpacked.

## Alternatives

- **The store in `.wishem/` of the project (D4).** Rejected. Each project gets a full copy of each package. A person who runs pnpm in the project uses the store of the user, so pnpm finds a `node_modules` of a different store and links again at each change of side. The store of the user also lets an install with no network use the packages of other projects. To change later: set `storeDir` in `pnpm-workspace.yaml`; pnpm then links again.
- **The workbench reads `.npmrc` (D5).** Rejected. pnpm reads it already, with the rules of pnpm (user, project, scopes, tokens). A second reader in the workbench can disagree with pnpm.
- **A read path for each package (D6).** A walk of each link of `<side>/node_modules` and of each slot gives the narrowest grant, but one flag for each package; a product with a few hundred packages passes the 32 KB command line of Windows. The chosen grant is `<side>/node_modules` and `node_modules/.pnpm`. The cost: a script can import a file of a package of the other side with a path into `.pnpm`. `checkScript` refuses such a path, and the isolation of scripts against code that attacks is #911.
- **Install only when a file changed.** Rejected for this change: an install with no change takes 0.5 s, and pnpm itself finds what to do. #969 adds the install after a change while the workbench runs.
- **Stop the workbench when the install fails.** Rejected: the packages that `node_modules` holds still work, and a designer with no network must still be able to work.
- **A `packageManager` field.** Rejected: a person's different pnpm would then download the pinned version, against "a person can run a different pnpm" of #967.
- **Names of the packages from the folder of the project.** Rejected: a folder name can be an invalid package name, and fixed names keep the lockfile the same.
- **A local registry (Verdaccio) in the tests.** Rejected for this change: `file:` folders give the same layout in `node_modules` with no server. #971 needs registry metadata (size, install scripts) and can add one.

## Security

No install script runs (D3). The read paths grow by two folders of package code; no read path is the root, a model folder, or the home folder (spec). The check process already reads with `--allow-fs-read=*`; it reads package files only through `registerPackage`. pnpm gets the environment of the workbench (it needs the tokens of `.npmrc` and the proxy); the script processes still get none.

## The names and the fields of the workspace files

Fixed names (`workbench`, `product`) keep the lockfile the same for each project and are always valid package names. `type: "module"` keeps the scripts ES modules. No root `package.json` and no `packageManager` field, so a person can run a different pnpm on the project (#967 **Agreed**).

## The entity diagram

The store "Project packages" holds the files of pnpm (`pnpm-workspace.yaml`, `package.json`, `pnpm-lock.yaml`, `node_modules/`). Their schema belongs to pnpm, not to Wishem, so the change adds no entity diagram for it.

## Reconciliation with the brief

- #967 says `onlyBuiltDependencies` is empty. pnpm 11 has no such setting. The same intent is `allowBuilds: {}` plus `--ignore-scripts` (D3).
- #967 lists the `minimumReleaseAge` facts as **Unverified**. Now verified for pnpm 11.25.0: on by default, 1440 minutes. The blueprint item can change to a fact in #969 or #971, which resolve versions.
- "A project has one lockfile, at the root" (**Agreed**) holds: `pnpm-lock.yaml` at the root, and the warning of foreign lockfiles.
