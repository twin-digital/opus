# Design record

Text that no implementer needs: the alternatives, the reconciliation, the decisions that a user sees, the probe facts, and the diagrams and sketches that the design points to.

## Reconciliation with #967, #969, and #968

- "An install is not an input" (#967 **Proposed**, #969 scope). Kept: no input runs pnpm, and a replay installs nothing. The request for an install is a control input (`packages/install`), as pause sets `running` (R20): the page reaches the storage only through the hub. The results of an install (`packages/lock`, `packages/report`) are inputs of the storage, as a hand edit is an input of the code storage, so that a replay and a rewind give the same part (R3). Neither is a later change of an undo.
- "The `package.json` of each side and the lockfile are a part of the state" (#967, #969). The part `packages` holds the three texts. `node_modules` is not state: the install makes it agree with the files.
- "The panel and the agent use one path: the same input" (#967 **Agreed**). `packages/add` and `packages/remove` accept each source. #971 sends them with the wish as source.
- "A package that the designer adds in the Packages panel needs no further approval" (#967 **Agreed**). The panel sends the input at once.
- "The workbench shell has a Packages panel, as it has the settings panel" (#967 **Agreed**). The page has no settings panel. The Packages panel is the first panel of the shell that is not a tool of the product. It is in the main area (see "The place of the panel").
- #968 "Open work": "an install while the workbench runs must restart the script processes". Not done in this form. A new package is readable with no restart (#968 D6). A restart of the workbench script process with its part kept is a new mechanism (`startScriptHost` and the proxy have no restart; "A `down` host never starts the process again"), and a restart of a product construct loses its live state, against the code-state rule that a rewind keeps the live state. The safety reason of that note (a link in a read path) is met by the link stop (D6). The cost: a changed version stays loaded until Stop and Run or a restart; the panel says so.
- #968 "#969 and #971 refuse a range that starts with `link:`, `file:`, or `workspace:`". D2 is stricter: an allow-list of characters and a grammar.
- #968 record: `minimumReleaseAge` is on by default (1440 minutes). With the default, pnpm 11.25.0 installs a younger version and writes `minimumReleaseAgeExclude` into `pnpm-workspace.yaml`. `--config.minimum-release-age-strict=true` makes the install fail with `ERR_PNPM_NO_MATURE_MATCHING_VERSION` and leaves the file unchanged (D5). The local registry gives each version an old `time`, and `fresh` the time of the call.

## Decisions that a user sees

Each was decided here. None meets all three conditions of "When to ask the owner": each can change later with no migration of a project.

1. **The place of the panel.** Options: (a) a panel in the main area after the product panel; (b) a button in the shell that opens a side sheet; (c) a tab of the product panel. Chosen: (a). It needs no new shell control and no new token, it shows with the product it changes, and it is in the scrolling column, so it does not meet the wish dock of #877 at the bottom. (b) needs a shell toolbar that does not exist (the app bar is a workbench view). (c) mixes the workbench side into the product panel.
2. **The first range is `latest`.** The designer does not need to know a version. pnpm resolves it, and the lockfile pins it. Other tags are refused, so a typo is not a tag lookup. Alternative: no first value (the designer must type a range).
3. **An add moves a package out of `devDependencies`.** The panel adds runtime packages (#967: `dependencies` are the runtime packages). A remove takes the name out of both fields.
4. **The same add is refused** with a text, so the designer sees why nothing changed.
5. **No restart after an install** (see the reconciliation), with the info callout for a changed version.
6. **A hand edit with a range that is not of the registry** is not installed while the workbench runs; the start install still installs it, with the link check of #968. Alternative: install it and stop the workbench at a link. Refused: a `file:` or git range runs no check of the source while the workbench runs. The same refusal covers a line of `pnpm-workspace.yaml` that the workbench did not write and a root `package.json`: pnpm reads `overrides`, `packageExtensions`, and `patchedDependencies` from the workspace file, and a root `package.json` is a project of the workspace.
7. **A link out of the project after an install stops the workbench.** Alternatives: stop only the processes of that side (needs a block of the construct manager and of the script host), or ignore it until the next start (a read path then reaches outside the project). The stop is simple and safe; the case needs an exotic sub-dependency of a registry package.
8. **Reinstall all** is `pnpm install --force`. Alternative: remove the `node_modules` folders first; refused because a running process reads them.

## Alternatives

- **Inputs that carry the resolved lockfile.** The payload of `packages/add` is `{ name, range, side }` (#967); the lockfile exists only after pnpm resolves it, so it comes in a later input.
- **The install state outside the hub** (an HTTP route of the workbench server). Refused: R20 (a subsystem communicates only with the hub), and the page reads state only through the link.
- **The storage in `workbench-app`.** Refused: the code storage, the replaced folder, and the link refusals are in `host-nodejs`; the install function comes from the caller, so `host-nodejs` gets no dependency on pnpm or on `scripts`.
- **The pnpm runner in `host-nodejs`.** Refused: the pinned `pnpm` is a dependency of `@thrashplay/wishem` only; the launcher gives the function.
- **A parser of TypeScript in the page for the importing scripts.** Refused: too large for the page bundle; a miss changes only the list of the check.
- **Verdaccio as the local registry.** Refused: a server package with many dependencies; the tests need four packages and two routes.
- **`blockExoticSubdeps`.** Not added (as in #968): a probe of #968 showed that it did not stop a `link:` below a `file:` parent, and the link stop covers the case.

## Facts of the probes

Probes of the plan review (pnpm 11.25.0, the pinned version; a local registry on `127.0.0.1`; the options of `INSTALL_ARGS`; no public registry call):

- A version with `time` 2020-01-01 installs. A version with no `time` installs (pnpm asks again with `Accept: application/json`).
- A version with `time` of now installs with the default options, exit 0, and pnpm writes `minimumReleaseAgeExclude: [fresh@1.0.0]` into `pnpm-workspace.yaml`. With `--config.minimum-release-age-strict=true` the exit code is 1, the line is `[ERR_PNPM_NO_MATURE_MATCHING_VERSION] 1 version does not meet the minimumReleaseAge constraint:`, followed by a line that names the version (`fresh@1.0.0 was published at ...`), and the file does not change.
- `pnpm install --force` with a lockfile at `noise` 1.0.0 and a registry that has 1.0.1 keeps `noise@1.0.0` in the lockfile ("Lockfile is up to date, resolution step is skipped").
- A missing package: exit 1, `[ERR_PNPM_FETCH_404] GET http://127.0.0.1:<port>/missing: Not Found - 404` and `missing is not in the npm registry, or you have no permission to fetch it.`
- A package with a `postinstall` script writes no file, and `pnpm-workspace.yaml` does not change.
- A change from `^1.0.0` to `^2.0.0` keeps `node_modules/.pnpm/noise@1.0.0` next to `noise@2.0.0`. A rewind to the old `package.json` and lockfile installs with the registry stopped.
- Node.js 24.16.0 and 26.13.1 with `--permission` and the two read paths: an import of a package that is not installed fails; after the install, a new load (`?load=2`) imports it in the same process; after the link changes to 2.0.0, a new load still gives 1.0.0 (the module cache and the real path cache), also when 1.0.0 is removed. A running process keeps the loaded version.
- `checkScript` reads `package.json` at each check (`createCheckSession.startCheck` calls `scriptPackages(folder)` for each request, and `scriptPackages` reads `<side>/package.json` each time), so a check after an add sees the new package. The session starts again when `node_modules/.pnpm/lock.yaml` changes. #971 depends on this.

Task 7.1 checks only the exact lines of the examples (the 404 line and the strict line).

## Not checked

- The fit of the new labels in the container diagram and the component diagrams (Task 3 renders them).
- Windows behavior.

## Terminal lines

```console
$ wishem workbench
wishem: install the packages with pnpm 11.25.0
wishem: the packages are installed
...
wishem: workbench at http://localhost:5173/
  (the designer adds simplex-noise ^4.0.0 to the product in the panel)
wishem: install the packages with pnpm 11.25.0
wishem: the packages are installed
  (the designer adds missing ^1.0.0)
wishem: install the packages with pnpm 11.25.0
wishem: pnpm: [ERR_PNPM_FETCH_404] GET https://registry.npmjs.org/missing: Not Found - 404
wishem: warning: the install of the packages failed (exit code 1). The workbench keeps the packages that node_modules holds.
```

## Class diagram

```mermaid
classDiagram
  class PackagesPart { files: PackageFiles; install: InstallState; installed: InstalledVersions }
  class InstallState { status; force?; restart?; message?; lines? }
  class PackageRef { side; name }
  class CodePart { path -> text }
  PackagesPart *-- InstallState
  InstallState o-- "0..*" PackageRef : restart
  PackagesPart ..> CodePart : panel finds importing scripts
```

## Sequence

```mermaid
sequenceDiagram
  participant P as Page (panel)
  participant H as Hub (part packages)
  participant S as Package storage
  participant N as pnpm process
  P->>H: packages/add {noise, ^1.0.0, product}
  H-->>S: applied (files differ from synced)
  S->>S: write product/package.json; manifestProblems
  S->>H: packages/report running
  S->>N: node pnpm.mjs install INSTALL_ARGS
  P->>H: packages/add {png, latest, product} (during the install)
  N-->>S: exit 0
  S->>S: part differs from basis: no lock
  S->>S: write; install again
  N-->>S: exit 0
  S->>H: packages/lock {lockfile, basis}; packages/report installed
  Note over S,N: exit 1 or 300 s: report failed with lines
  P->>H: hub/rewind (undo)
  H-->>S: applied (files differ)
  S->>S: copy hand edits to .wishem/replaced/, write, install
```

## UI sketch

```text
┌ main: panel column ───────────────────────────────┬ Run ─────────┐
│ Product panel …                                   │ …            │
│ ┌ Packages ─────────────── [INSTALLED] [Reinstall all] ┐          │
│ │ WORKBENCH                                          │          │
│ │ png        latest   1.0.0                 [Remove] │          │
│ │ PRODUCT                                            │          │
│ │ noise      ^2.0.0   2.0.0                 [Remove] │          │
│ │ ┌ Remove noise from the product? ──────────────┐   │          │
│ │ │ These scripts import noise. They fail to load │   │          │
│ │ │ after the remove.   scripts/Count.ts          │   │          │
│ │ │                          [Cancel] [Remove]    │   │          │
│ │ └───────────────────────────────────────────────┘   │          │
│ │ Name [          ] Range [latest  ] Side [Product▾]  │          │
│ │                                     [Add package]  │          │
│ │ Not added. <problem>                               │          │
│ └────────────────────────────────────────────────────┘          │
└───────────────────────────────────────────────────────────────────┘
```

## Package impact

| Package                                    | Published | Bump  | Why                                                                                                       |
| ------------------------------------------ | --------- | ----- | --------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`                  | private   | minor | the part `packages`, its inputs and rules                                                                 |
| `@thrashplay/wishem-scripts`               | private   | minor | `packageImports`, `packageNameOf` in the root entry, `installedVersions`                                  |
| `@thrashplay/wishem-host-nodejs`           | private   | minor | the package storage, `startConstruct` option `packages`                                                   |
| `@thrashplay/wishem-agent`                 | private   | minor | later changes and notes of the package inputs                                                             |
| `@thrashplay/wishem-workbench-app`         | private   | minor | the panel, the wiring of `start.ts`, `fatal`                                                              |
| `@thrashplay/wishem` (`workbench-archive`) | private   | minor | `force`, `phase`, `lines`, `installMessage`, the option `packages`, the local registry and the guide test |

No package and no dependency between packages is added: host-nodejs gets the install function from its caller. `render.mjs --check` needs the relationship labels (Task 3).

## Container diagram

The whole container level after the change. A relationship marked `new` or `changed` is the change of this plan; each other relationship is in main (`openspec/specs/wishem/architecture/diagrams`). The labels of the other relationships are shortened here. The changed ones: the workbench process starts the pnpm process at the start and after a change of the packages (changed); the workbench process reads, watches, and writes the package files (new); the designer edits `package.json` (new).

```mermaid
flowchart LR
  designer([Designer]); user([End user]); registry[(npm registry - external)]
  subgraph wishem [Wishem]
    page[Page]; wp[Workbench process]; cmd[Wishem command process]; pnpm[pnpm process]
    wsp[Workbench script process]; pcp[Product construct process]; check[Check process]; ccp[Code check process]
    reaper[Reaper]; model[(Model folder)]; pmodel[(Product model folder)]; blobs[(Hidden byte stores)]
    pscripts[(Product scripts folder)]; wscripts[(Workbench scripts folder)]; views[(Views folders)]; pkgs[(Project packages)]
    pixiP[PixiJS process]; pixi[PixiJS page]; sample[Sample construct process]; reactS[React page server]; react[React page]
    godotR[Godot runner]; godot[Godot application]; build[(Product build)]; prodP[Product process]; cons[Construct process]
    prodPage[Product page]; godotB[Godot application of the build]; arch[Archive writer]; archive[(Workbench archive)]
  end
  designer -->|uses| page & cmd & pixiP & pixi & godotR & sample & reactS & react
  designer -->|Edits files| model & pmodel & pscripts & wscripts & views
  designer -->|Edits package.json - new| pkgs
  designer -->|Installs npm| archive
  page -->|link WebSocket: packages/add, remove, install - changed| wp
  wp -->|Starts at the start and after a change of the packages - changed| pnpm
  wp -->|Reads, watches, and writes the package files - new| pkgs
  pnpm -->|Installs| pkgs
  pnpm -->|Gets the packages HTTPS| registry
  wsp & pcp & check -->|Imports the packages of its side| pkgs
  ccp -->|Reads the types| pkgs
  wp & cmd -->|Reads, watches, and writes| model & pmodel & blobs & views
  wp -->|Reads, watches, and writes| pscripts & wscripts
  wp -->|Starts, stops, and calls the handlers| wsp
  wp -->|Starts, stops, reaches the hub, and gives bytes| pcp
  cmd -->|Reads the product packages to bundle them| pkgs
  pcp & check -->|Reads| pscripts
  wsp -->|Reads and watches| wscripts
  reaper -->|Kills SIGKILL| wsp
  pixiP & reactS -->|Passes the link and bytes| sample
  pixi & react -->|Connects to the hub WebSocket| pixiP & reactS
  godotR -->|Carries the link TCP| sample
  godotR -->|Starts and copies the screenshots Docker| godot
  cmd -->|Writes| build
  prodP -->|Starts and stops| cons
  cons -->|Reads| build
  prodPage & godotB -->|Connects to the hub| cons
  prodP -->|Starts| godotB
  user --> prodP & prodPage & godotB
  arch -->|Writes| archive
  arch -->|Starts| cmd
  cmd -->|Starts for the load check| cons
```

## Open work and issues

- #971: the tools send `packages/add` and `packages/remove` with the wish as source; they use the rules of D2 and the state of D1.
- #1199: the read paths of each side; the link stop of D6 stays until it lands.
- #1202, #1203: not touched.
- Bugs that touch the same files or behavior: #1201 and #1205 (flaky tests; not changed). #1183 (a test of the asset watch of `host-nodejs` fails at times in CI): the watch tests of Task 2 use the same `fs.watch` pattern, so they wait for the event `onSync` and have an own limit of at least 3 times the expected time. #1196 (a rewind keeps a code file that was not state): the three package files are always state (a text or `null`), so a rewind to `null` removes the file, with a copy of a hand edit. #1065 (the model storage writes over a hand edit): the package storage compares and copies (D3). #1063 and #1039 (a cut browser run leaves the e2e server): the mode `--packages` uses the same server code and does not fix them. #1188, #1137, #943: not touched; the new labels keep inside their groups.
