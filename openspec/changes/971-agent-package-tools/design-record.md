# Design record

Text that no implementer needs: the reconciliation, the alternatives, the probe facts, and the whole container level.

## Reconciliation with #967 and #971

- #967 **Agreed**, Approval: "A package that the agent adds needs the approval of the designer. The wish pauses. The workbench shows the name, the version, the side (workbench or product), the size, and if the package has an install script. The designer selects **Allow** or **Deny**." D1, D3, D6, the UI.
- #967 **Agreed**: "This is the one exception to 'changes are live' of #870." The rest of a wish stays live; only `addPackage` waits.
- #967 **Agreed**: "A package that the designer adds in the Packages panel needs no further approval." Not changed (#969).
- #967 **Agreed**: "The panel and the agent use one path: the same input." The tools send `packages/add` and `packages/remove` (D3, D7).
- #967 **Proposed**, The agent: the two tools, the result with the entry points and the types, `checkScript` against the packages of its side (#968/#970 did it), and the topic **packages**. This change settles them; the blueprint text moves into the specs of this change.
- #967 **Proposed**, Safety: "The workbench says so when the agent asks for it" (a package that needs an install script). The request shows it, and the result warns (D3).
- #971: "Decide question 3 of the brief." D2: `pnpm view` of the pinned pnpm.
- #971 Not in scope: a list of packages that need no approval. Not built.
- The brief of the plan names the cases: timeout, stop, removal of an imported package, undo, rewind, replay, a second request. D8.

## Decisions that a user sees

- The request is in the turn of the wish in the wish dock.
- The limit of a request is 10 minutes in total. One call of `addPackage` waits at most 4 minutes, then gives `pending`, and the next call with the same input joins the request. The wish limit of 15 minutes does not count the wait.
- The request shows the range that goes into `package.json`, and `None in the package` when the package has no install script (the scripts of its dependencies are not checked).
- An undo removes the request lines of the undone wish.
- One request at a time; a second request while one waits is refused.
- The size is the unpacked size of the package itself; the number of its dependencies shows as a number.
- An add with the range that the side already has needs no approval.
- A removal needs no approval.

None passes the test of "When to ask the owner": each one is easy to change later, and none removes a feature.

## Alternatives

- **Q3, the metadata:** (a) `pnpm view` (chosen, D2). (b) An HTTP GET of the document from the registry in the workbench process: it needs the registry and the authentication of the `.npmrc` files of the user, which the workbench does not read (#968 D5), so a private registry would fail. (c) A dry run `pnpm install --lockfile-only` in a copy of the project: it gives the whole tree but no size and no install script in a lockfile of version 9, and it takes longer. (d) The size of all dependencies: it needs one document for each package of the tree; rejected for the cost and the time of the wait.
- **The request as state of the tool server only** (a promise in the session, the page asks the tool server over HTTP): rejected by R20 and R3. The answer of the designer would not be in the record, and the page would need a second channel.
- **The request in the part `packages`:** the request belongs to a wish; the wish dock reads the part `agent`, and a stop and an end of the wish must end the request. Rejected.
- **A modal dialog:** hides the stage, and a dialog for each wish on a second page is noise. **The Packages panel:** below the fold in the main column, and far from the wish. Both rejected.
- **No own limit for a request:** a forgotten request would keep the wish running and block each new wish. Rejected. **A limit in the tool:** the time would not be an input, so the record would not hold the end of the request. The agent subsystem sends `expired` instead (D6).
- **The types through `checkScript` of a probe script:** gives problems, not paths. The checker gets a resolve request with the same rules (D4).
- **A new read tool for the types:** more surface; the result of `addPackage` (also with the same range) gives the text. Rejected for now.

## Facts of the probes

On this branch (`048598d6`), pnpm 11.25.0, the local registry of `workbench-archive/tests/local-registry.ts` with `noise`, `noise-2`, `with-script`, and `fresh`, `pnpm_config_registry` set, an empty folder:

- `pnpm view noise@^1.0.0 --json`: one object, version `1.0.0`, `dist` with `tarball`, `integrity`, `shasum`, `versions`, `dist-tags`, `time`. No `unpackedSize` (the local registry does not write it; the npm registry does for most packages).
- `pnpm view noise@latest --json` and `noise@*`: one object, version `2.0.0` (the highest).
- `pnpm view with-script@^1 --json`: holds `"scripts": { "postinstall": "node postinstall.js" }`.
- `pnpm view fresh@^1 --json`: `time["1.0.0"]` is the time of the request.
- `pnpm view missing@^1 --json`: exit code not 0, standard output `{ "error": { "code": "ERR_PNPM_FETCH_404", "message": "GET http://127.0.0.1:<port>/missing: Not Found - 404" } }`.
- `pnpm config get registry`: the local registry.
- The registry got one request for each view (`/noise`, …).

- Review probes (pnpm 11.25.0, local registry): `pnpm view` runs the `.pnpmfile.mjs` of the cwd; `--ignore-pnpmfile` is refused by `view`, and `--config.ignore-pnpmfile=true` stops the file. `view` ignores the minimum release age (a fresh 1.1.0 shows for `^1.0.0`, also with `--config.minimum-release-age=1440`). With a closed registry, the default `view` ends after 70.5 s with `ERR_PNPM_META_FETCH_FAIL`, and `--config.fetch-retries=0` gives that error in 0.6 s (`--fetch-retries` is refused by `view`). `view` requests the full document (`Accept: application/json`), and the install requests the abbreviated one, so `time`, `scripts`, and `dist.unpackedSize` of the npm registry reach the view.

Not checked: the effect of `MCP_TOOL_TIMEOUT` and the idle limit of the HTTP client of the Claude command (the plan does not depend on them: one call waits at most 4 minutes for the answer, test guide step 13 is manual); a call whose install after **Allow** lasts more than 5 minutes; `pnpm view` with a private registry and a token; the output of `pnpm view` for a range with a prerelease; an install with the minimum release age on a range that has a fresh version (only the view was probed).

## Container diagram

The whole container level after the change. A relationship marked `new` is the change of this plan; each other relationship is in main. The labels of the other relationships are shortened here.

```mermaid
flowchart LR
  designer([Designer]); user([End user]); registry[(npm registry - external)]; claude[Agent process - external]
  subgraph wishem [Wishem]
    page[Page]; wp[Workbench process]; cmd[Wishem command process]; pnpm[pnpm process]
    wsp[Workbench script process]; pcp[Product construct process]; check[Check process]; ccp[Code check process]
    reaper[Reaper]; areaper[Agent reaper]; model[(Model folder)]; pmodel[(Product model folder)]; blobs[(Hidden byte stores)]
    pscripts[(Product scripts folder)]; wscripts[(Workbench scripts folder)]; views[(Views folders)]; pkgs[(Project packages)]
    pixiP[PixiJS process]; pixi[PixiJS page]; sample[Sample construct process]; reactS[React page server]; react[React page]
    godotR[Godot runner]; godot[Godot application]; build[(Product build)]; prodP[Product process]; cons[Construct process]
    prodPage[Product page]; godotB[Godot application of the build]; arch[Archive writer]; archive[(Workbench archive)]
  end
  designer -->|uses| page & cmd & pixiP & pixi & godotR & sample & reactS & react
  designer -->|Edits files| model & pmodel & pscripts & wscripts & views
  designer -->|Edits package.json| pkgs
  designer -->|Installs npm| archive
  page -->|link WebSocket, also agent/approve| wp
  wp -->|Starts at the start and after a change of the packages| pnpm
  wp -->|Reads the metadata of a package - new| pnpm
  wp -->|Reads, watches, and writes the package files| pkgs
  pnpm -->|Installs| pkgs
  pnpm -->|Gets the packages HTTPS| registry
  wsp & pcp & check -->|Imports the packages of its side| pkgs
  ccp -->|Reads the types| pkgs
  wp -->|Starts, stops, and sends code| ccp
  wp -->|Starts, stops, and sends the wish| claude
  claude -->|Calls the tools MCP| wp
  wp -->|Starts| areaper
  areaper -->|Kills| claude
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

The container level gets one relationship. The component level of the workbench process gets two relationships: tool server to pnpm process ("Reads the metadata of a package [child process]") and tool server to the project packages, a new store card outside the boundary ("Reads the entry points and the types [file system]"). The context level does not change: the label "Gets the packages of a project [pnpm, HTTPS]" covers the metadata.

## Terminal lines

The view prints no line. A failed view gives its reason only to the agent. The agent subsystem prints no new line; the request shows in the page.
