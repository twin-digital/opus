# Design

## Context

See `proposal.md` (Why, and the conditions of the owner) for the motivation.

These facts are from `main` at 563e5f41. Each one was read in the repository or on GitHub on 2026-11-28.

- Two releases exist. The lead agent made both by hand with `gh release create`. `wishem-sample-product-v0.1.0` is a prerelease with `sample-product.tar.gz` (the product build of the sample product with the page and the Godot pack). `wishem-workbench-v0.1.0` is a prerelease with `wishem-workbench-0.1.0.tgz`. The notes of each one give the install or the run steps, the commit, and the notice. The steps are in "Release steps" of `workbench-archive/README.md` and of `product-build/README.md`.
- `docs/designer-guide.md` gives the install command with the URL `https://github.com/twin-digital/opus/releases/download/wishem-workbench-v0.1.0/wishem-workbench-0.1.0.tgz`.
- Each Wishem package has the version `0.0.0` on `main`. The Version Packages pull request (#454) is open since 2026-11-03. It gives `0.1.0` to 17 Wishem packages. It does not name `workbench-archive` yet, because GitHub updated it before #846 merged.
- `.changeset/config.json` has `privatePackages: { version: true, tag: true }` and no Wishem group. So each Wishem package has its own version, and the publish of changesets makes a tag `<name>@<version>` and a GitHub release (not a prerelease) for each private package that gets a new version. The releases of the private package `@thrashplay/farwatch` (for example `@thrashplay/farwatch@0.1.5`) show this.
- `ci.yaml` calls `publish.yaml` on a push to `main` after `lint-build-test`. The `publish` job runs `changesets/action`. Its output `publishedPackages` is the list of `{ name, version }` that the run released, private packages too. The jobs `release-assets-matrix` and `release-assets` already use this output: a package with a `release-assets` script gets its files on the release `<name>@<version>`.
- `docs/CICD.md` gives the rules for a new workflow: credentials only in the push-to-`main` CI run through `workflow_call`, never behind `workflow_run`; event values reach `run:` through `env:`; no `tags:` filter on `ci.yaml`.
- The archive writer is `writeWorkbenchArchive({ version, out })` of `workbench-archive`. The product builder is `buildProduct(options)` of `product-build`. The Godot pack needs Docker. The `ubuntu-latest` runner has Docker and `gh`.
- The lead agent must not change `.github/workflows/`, `.changeset/config.json`, or `docs/CICD.md` without the permission of the owner (`docs/autonomous-flow.md`, "Where a change is permitted").

## Goals / Non-Goals

**Goals:**

- Each new Wishem version on `main` makes the two prereleases of the releases by hand, with the same tag form, the same file names, and notes of the same form.
- A release is never published with a missing file, and an existing release never changes.
- The files of each release are checked as the release steps by hand check them: an install with npm and a run of the product build.
- A release refuses to run when a Wishem package is not private.
- The token that can write to the repository is only in the environment of the step that publishes.
- The same command makes a release by hand when the workflow fails.

**Non-Goals:**

- A publish to npm, or a public npm package.
- A licence. Each archive keeps "All rights reserved".
- A release of a product of a designer. Only the sample product has a release.
- A change to the releases that changesets makes for each Wishem package (`@thrashplay/wishem-<name>@<version>`). See Q6.
- A change to `ci.yaml`.
- An update command for the workbench.

## Decisions

The decisions D1 to D4 are choices of the owner. Each one gives a recommendation and the alternatives. The plan follows each recommendation. "Open questions" asks the owner each one. The other decisions are decisions of the lead agent.

### D1. What makes a release (owner choice, Q1)

**Recommendation: the publish of changesets in the CI run of `main`.** A release is made when `publishedPackages` of the `publish` job names `@thrashplay/wishem-workbench-archive` or `@thrashplay/wishem-sample-product`. This is the moment when the Version Packages pull request merges. It is the "Wishem version changes on `main`" of the issue. It uses the output that `release-assets` already uses, and it runs only after the checks of that commit pass.

Alternatives:

- **Each push to `main`, for each release whose tag does not exist.** A failed release then repeats itself at the next push. But each push to `main` runs a job, and a release can start from a commit that is not the commit of the Version Packages merge.
- **A manual start (`workflow_dispatch`) with a version.** A person starts each release. This is near to the release by hand, and it is not the automatic release of option B of #545.
- **A tag that a person pushes.** `docs/CICD.md` forbids a `tags:` filter on `ci.yaml`, and a separate workflow with a tag trigger holds the token outside the CI run.

### D2. The Wishem version (owner choice, Q2)

**Recommendation: one version for all Wishem packages**, with this group in `.changeset/config.json`:

```json
"fixed": [["@grinbox/server", "@grinbox/web", "@grinbox/shared"], ["@thrashplay/wishem-*"]]
```

A changeset of any Wishem package then gives each Wishem package the new version. A fix in `hub` makes a new workbench version and a new sample product version, because both hold `hub`. The version in the name of each release is the Wishem version.

Alternatives:

- **The version of each release package.** No configuration changes. But a changeset of `hub` alone makes no new version of `workbench-archive`, so the fix gets no release. Each change must remember to name `workbench-archive` and `sample-product`, and no check finds a change that forgets it.
- **A version file of Wishem (`nodejs/wishem/VERSION`) that a person changes.** It is separate from changesets, and the Version Packages pull request does not change it.

(**Unverified**: that `fixed` of `@changesets/config` accepts the glob `@thrashplay/wishem-*`. Task 4 checks it with `pnpm exec changeset status`. If the glob is not accepted, the group names each Wishem package, and `release` gets a unit test that each Wishem package is in the group.)

### D3. The tag, the kind, and the notes of a release (owner choice, Q3)

**Recommendation: the form of the releases by hand.** The tags are `wishem-workbench-v<version>` and `wishem-sample-product-v<version>`. Each release is a prerelease. The URL of the install command keeps the form that the designer guide gives. Wishem is not complete, and a prerelease does not become the "Latest" release of the repository.

Alternatives:

- **One release `wishem-v<version>` with both files.** One version gives one release. But the designer and the end user are different persons, and the URL of the install command changes form.
- **The releases of changesets with the `release-assets` hook.** `workbench-archive` and `sample-product` get a `release-assets` script, and no workflow file changes. But the tag is `@thrashplay/wishem-workbench-archive@<version>` (the URL holds `%40` and `%2F`), the release is not a prerelease, the notes are the changelog, and the hook has no check that installs the archive.

### D4. Which releases (owner choice, Q4)

**Recommendation: the workbench and the sample product, with the page and the Godot pack**, as the releases by hand. The sample product release lets a collaborator run a product with no workbench.

Alternatives:

- **The workbench only.** The job is faster (no Godot image), but the end-user path has no release.
- **The sample product with the page only.** No Docker in the job, but the release has less than the release by hand of #543.

### D5. A new package `release` with one command

The logic is TypeScript in a new private package `@thrashplay/wishem-release` (`nodejs/wishem/release`), with the bin `wishem-release` (`bin/wishem-release.js` imports `dist/cli.js`). The workflow file only calls the command. So the logic has unit tests and guide tests, and the same command makes a release by hand.

- `plan` reads `PUBLISHED_PACKAGES` (the JSON of `publishedPackages`), selects the release units, checks that the version of the checkout is the published version, and skips each unit whose tag exists. It prints the plan as JSON on stdout and its lines on stderr.
- `make --releases <json> --out <dir>` checks that each Wishem package is private, writes the files of each planned release, checks them, and writes `<dir>/<tag>/release.json` and `<dir>/<tag>/notes.md`.
- `publish --from <dir> [--dry-run]` publishes each release folder of `<dir>`.

Alternatives: a script in `workbench-archive` (it would then depend on `product-build` for the sample product, and the archive package would hold CI code); `run:` blocks of shell in the workflow (no unit test, and a fault shows only in CI); the `release-assets` hook (see D3).

The dependencies of `release`: `workbench-archive` (`writeWorkbenchArchive`), `product-build` (`buildProduct`), `sample-product` (the model folder, the product code, and the React views), and `renderer-godot` (the folder of the Godot views). The package goes into the layer "Checks and releases" with `docs-check` and `workbench-archive`. It holds no construct and starts no hub.

### D6. The release units

Each unit is a constant of `release`. No other unit exists.

| Unit             | Package of the version                 | Tag                                | Title                             | Files                                          |
| ---------------- | -------------------------------------- | ---------------------------------- | --------------------------------- | ---------------------------------------------- |
| `workbench`      | `@thrashplay/wishem-workbench-archive` | `wishem-workbench-v<version>`      | `Wishem workbench <version>`      | `wishem-workbench-<version>.tgz`, `SHA256SUMS` |
| `sample-product` | `@thrashplay/wishem-sample-product`    | `wishem-sample-product-v<version>` | `Wishem sample product <version>` | `sample-product.tar.gz`, `SHA256SUMS`          |

The sample product build uses the options of the release by hand: `--product-code @thrashplay/wishem-sample-product`, the React views of `sample-product/views/react`, the Godot views of `renderer-godot/godot/views`, `--name sample-product`, and `--step-ms 500`. `SHA256SUMS` has the form of `sha256sum`, as `upload-release-assets.js` writes it.

### D7. The notes

The notes are two templates in `release/notes/` (`workbench.md` and `sample-product.md`), with the text of the notes of the releases by hand. `make` replaces `{version}`, `{commit}` (the short commit), `{repo}`, and `{tag}`. `{repo}` is `GITHUB_REPOSITORY`, or `twin-digital/opus` when it is not set. The install command of the workbench notes is `npm install -g https://github.com/{repo}/releases/download/{tag}/wishem-workbench-{version}.tgz`. A unit test compares the notes of `0.1.0` at 563e5f41 with the notes of the release by hand `wishem-workbench-v0.1.0`, except the first line.

### D8. The checks before a publish

`make` writes each release in a staging folder `<out>/.<tag>.staging-<hex>` and renames it to `<out>/<tag>` only after the checks pass. A stop or a failure removes the staging folder.

- **Private packages.** Before it writes a file, `make` reads each `package.json` in `nodejs/wishem/` and refuses a package that does not have `"private": true`. This is the condition of the owner in #545 (question 3).
- **Workbench.** `make` installs the archive with `npm install --global --prefix <tmp> <archive>` in a new temporary folder outside the checkout, runs `<tmp>/bin/wishem`, and expects exit code 2 and the four usage lines. It removes the folder.
- **Sample product.** `make` extracts the archive in a new temporary folder, runs `node run.mjs --port 0` in its own process group, waits for the line `wishem: page at`, sends `SIGTERM`, and expects exit code 0. It kills the group and removes the folder in a `finally` block.

Each check has its own time limit: 300 seconds for the install, 60 seconds for the line of the page, and 15 seconds for the end. Task 2 measures each time and keeps each limit at least 3 times the measured time.

### D9. The publish: a draft first, and no change to an existing release

For each `<from>/<tag>/release.json`, `publish`:

1. Checks the tag with `gh api repos/{repo}/git/matching-refs/tags/<tag>` and an exact match. When it exists, it prints `wishem-release: <tag> exists. No release.` and goes to the next release.
2. Deletes each draft release whose tag name is `<tag>`. A stopped run can leave one.
3. Runs `gh release create <tag> --draft --prerelease --target <commit> --title <title> --notes-file notes.md <files>`.
4. Reads the draft with `gh release view <tag> --json assets,isDraft` and compares the name and the size of each asset with the files.
5. Checks the tag again (step 1). Then it runs `gh release edit <tag> --draft=false`. GitHub makes the tag on `<commit>` at this step.

When step 3, 4, or 5 fails, `publish` runs `gh release delete <tag> --yes` on the draft, prints the reason, and ends with exit code 1. A draft has no tag, so the delete removes no tag. The environment variable `WISHEM_RELEASE_GH` gives the path of `gh` (default `gh`). Only the tests set it.

The publish is idempotent: a second run finds each published tag in step 1 and changes nothing. A release that was not published is made again from step 2.

### D10. The workflow

`.github/workflows/wishem-release.yaml` (new):

```yaml
name: Wishem release
on:
  workflow_call:
    inputs:
      published-packages:
        type: string
        required: true
permissions: {}
env:
  CI: 1
  HUSKY: 0
  TURBO_TELEMETRY_DISABLED: 1
jobs:
  plan:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read
    outputs:
      releases: ${{ steps.plan.outputs.releases }}
      has-releases: ${{ steps.plan.outputs.has-releases }}
    steps:
      - uses: actions/checkout@<the SHA pin of publish.yaml> # v7.0.1
        with:
          persist-credentials: false
      - uses: ./.github/actions/setup
      - run: pnpm exec turbo run build --filter @thrashplay/wishem-release
      - id: plan
        env:
          PUBLISHED_PACKAGES: ${{ inputs.published-packages }}
          GH_TOKEN: ${{ github.token }}
        run: node nodejs/wishem/release/bin/wishem-release.js plan --github-output "$GITHUB_OUTPUT"
  release:
    needs: plan
    if: needs.plan.outputs.has-releases == 'true'
    runs-on: ubuntu-latest
    timeout-minutes: 60
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@<the SHA pin of publish.yaml> # v7.0.1
        with:
          persist-credentials: false
      - uses: ./.github/actions/setup
      - uses: actions/cache/restore@<the SHA pin of publish.yaml> # v6.1.0
        with:
          path: .turbo/cache
          key: turbo-${{ runner.os }}-${{ github.sha }}
          restore-keys: |
            turbo-${{ runner.os }}-
      - run: pnpm exec turbo run build --filter "@thrashplay/wishem-release..."
      - name: Make the files
        env:
          RELEASES: ${{ needs.plan.outputs.releases }}
        run: node nodejs/wishem/release/bin/wishem-release.js make --releases "$RELEASES" --out .wishem-release
      - name: Publish
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: node nodejs/wishem/release/bin/wishem-release.js publish --from .wishem-release
```

`.github/workflows/publish.yaml` gets one job:

```yaml
wishem-release:
  needs: publish
  if: needs.publish.outputs.published == 'true'
  permissions:
    contents: write
  uses: ./.github/workflows/wishem-release.yaml
  with:
    published-packages: ${{ needs.publish.outputs.publishedPackages }}
```

- `plan --github-output <file>` appends `releases=<json>` and `has-releases=<true|false>` to the file, as `release-asset-packages.js` does in its step.
- The `plan` job holds a read token only. The steps that build and make the files have no token in their environment. Only the `Publish` step has `GH_TOKEN`. This is the pattern of the job `release-assets`.
- The release uses `GITHUB_TOKEN`, not the App token. A release that `GITHUB_TOKEN` makes starts no other workflow, and no workflow needs to start.
- `ci.yaml` does not change. Its `publish` job gives the ceiling `contents: write`. The calls are ci → publish → wishem-release, three levels. GitHub permits four.
- A failed `wishem-release` job does not change the result of the `publish` job, the npm publish, or the images.

Alternatives: the jobs inline in `publish.yaml` (the Wishem steps then mix with the steps of the other products); a job in `ci.yaml` (it needs a new output of `publish.yaml`, and `ci.yaml` changes); a workflow with its own `push` trigger (`docs/CICD.md` forbids credentials outside the CI run).

### D11. The documents

- `release/README.md`: the commands, the units, the checks, the exit codes, and the release by hand with the same commands.
- `workbench-archive/README.md` and `product-build/README.md`: "Release steps" says that the workflow makes each release when the Wishem version changes, and links to `release/README.md` for a release by hand.
- `docs/autonomous-flow.md` (line 131): a release of Wishem is a prerelease that the release workflow makes. The lead agent makes one by hand only when the workflow fails, with `wishem-release`.
- `docs/designer-guide.md`, "Install a new version": the list of the workbench releases is at `https://github.com/twin-digital/opus/releases?q=wishem-workbench`.
- `docs/roadmap.md`: #550 in the row of A6.
- `docs/CICD.md`: a row for `wishem-release.yaml` in the table of the workflows, and a section under "Publish" (with the owner's permission).
- `nodejs/wishem/CLAUDE.md`: a line for `release` in "Packages".
- The architecture document: see the two diagrams below.

## C4 system context diagram after the change

New: a relationship from Wishem to "GitHub releases" with the label "Makes the prereleases [GitHub API, HTTPS]". Changed: the card of "GitHub releases" says that it holds the workbench archive and the product builds. The other elements do not change.

```mermaid
flowchart TB
  designer([Designer])
  enduser([End user])
  wishem[Wishem<br/>Software System]
  gh[GitHub releases<br/>External system<br/>Holds the workbench archive and the product builds]
  npm[npm registry<br/>External system]
  designer -->|Starts it, edits files, and looks at the page<br/>terminal, text editor, web browser| wishem
  enduser -->|Runs a product build and looks at it<br/>terminal, web browser, Godot| wishem
  designer -->|Downloads the workbench archive<br/>npm, HTTPS| gh
  designer -->|Gets the third-party packages<br/>npm, HTTPS| npm
  wishem -->|Makes the prereleases<br/>GitHub API, HTTPS| gh
```

## C4 container diagram after the change

New: the release job (Node.js, in GitHub Actions) and the external system "GitHub releases", with the relationships "Writes [file system]" to the workbench archive and to the product build, "Starts [Docker]" to the Godot export, and "Makes the prereleases [GitHub API, HTTPS]" to GitHub releases. Changed: the row of the archive writer says that the lead agent runs it only for a release by hand. The release job imports `writeWorkbenchArchive` and `buildProduct`, so it has no relationship to the archive writer or to the Wishem command process (the rule "A relationship is an import"). The other containers and relationships do not change. The diagram shows them in short form.

```mermaid
flowchart TB
  designer([Designer])
  enduser([End user])
  ghr[GitHub releases<br/>External system]
  subgraph wishem[Wishem]
    page[Page<br/>React, web browser]
    wb[Workbench process<br/>Node.js]
    cmd[Wishem command process<br/>Node.js]
    pcp[Product construct process<br/>Node.js]
    mf[(Model folder<br/>JSON files)]
    pmf[(Product model folder<br/>JSON files)]
    others[Sample construct process, React page server, React page,<br/>PixiJS process, PixiJS page, Godot runner, Godot application]
    gexp[Godot export<br/>Godot, Docker]
    build[(Product build<br/>files)]
    pp[Product process<br/>Node.js]
    ppage[Product page<br/>React, web browser]
    pgodot[Godot app of a build<br/>GDScript, Godot]
    writer[Archive writer<br/>Node.js]
    archive[(Workbench archive<br/>files)]
    rel[Release job<br/>Node.js, GitHub Actions]
  end
  designer --> page
  designer --> wb
  designer --> cmd
  designer -->|Installs<br/>npm| archive
  page -->|Gets page code, connects to the hub| wb
  wb -->|Starts, stops, and reaches the hub| pcp
  cmd -->|Starts, stops, and reaches the hub| pcp
  wb -->|Reads, watches, and writes| mf
  wb -->|Reads, watches, and writes| pmf
  cmd -->|Writes<br/>file system| build
  cmd -->|Starts<br/>Docker| gexp
  pp -->|Reads<br/>file system| build
  ppage -->|Gets page code, connects to the hub| pp
  pp -->|Starts<br/>child process| pgodot
  enduser --> pp
  enduser --> ppage
  enduser --> pgodot
  writer -->|Writes<br/>file system| archive
  rel -->|Writes<br/>file system| archive
  rel -->|Writes<br/>file system| build
  rel -->|Starts<br/>Docker| gexp
  rel -->|Makes the prereleases<br/>GitHub API, HTTPS| ghr
```

Table rows after the change (new or changed):

| Element         | Type                               | Responsibility                                                                                                                                                                                                                     |
| --------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release job     | Container: Node.js, GitHub Actions | Runs `wishem-release` in the CI run of `main` after a new Wishem version. Writes the workbench archive and the product build of the sample product (`workbench-archive`, `product-build`), checks them, and makes the prereleases. |
| Archive writer  | Container: Node.js                 | Copies the run-time Wishem packages of the checkout, builds `start.js` of `workbench-app`, and writes the workbench archive with its notices. The lead agent runs it only for a release by hand.                                   |
| GitHub releases | External system                    | Holds the workbench archive and the product builds. The designer downloads the workbench archive with npm.                                                                                                                         |

The package dependency view gets the card of `release` in the layer "Checks and releases", with arrows to `workbench-archive`, `product-build`, `sample-product`, and `renderer-godot`, and a new arrow in the dev line of `docs-check`. `render.mjs` writes it. The component diagrams, the dynamic diagram, and the entity diagram do not change.

## Main flow

```mermaid
sequenceDiagram
  participant CI as ci.yaml (push to main)
  participant P as publish.yaml: publish
  participant WP as wishem-release: plan
  participant WR as wishem-release: release
  participant D as Docker
  participant N as npm registry
  participant G as GitHub API
  CI->>P: after lint-build-test
  P->>P: changesets publish (Version Packages merged)
  P-->>WP: publishedPackages
  WP->>G: tag wishem-workbench-v0.2.0 exists? (read token)
  G-->>WP: no
  WP-->>WR: releases (JSON)
  WR->>WR: check that each Wishem package is private
  WR->>WR: writeWorkbenchArchive, buildProduct
  WR->>D: export the Godot pack
  WR->>N: npm install of the archive (check)
  WR->>WR: node run.mjs --port 0 (check)
  WR->>G: delete old drafts, create draft, upload files (GH_TOKEN)
  WR->>G: read the draft, compare the assets
  WR->>G: tag exists? then edit --draft=false
  Note over WR,G: Error paths
  WR--xWR: a check fails: no request to G, exit 1
  WR->>G: an upload fails: delete the draft, exit 1
  WP->>G: the tag exists: skip the unit (no release, exit 0)
```

## Interfaces

All in `@thrashplay/wishem-release` (private). The root entry exports them for the tests and for `src/cli.ts`.

```ts
export type ReleaseUnit = 'workbench' | 'sample-product'

export interface PublishedPackage {
  name: string
  version: string
}

export interface PlannedRelease {
  unit: ReleaseUnit
  version: string
  tag: string
}

/** The release units of D6. */
export const RELEASE_UNITS: Readonly<
  Record<ReleaseUnit, { packageName: string; tag: (version: string) => string; title: (version: string) => string }>
>

export interface PlanOptions {
  published: readonly PublishedPackage[]
  /** The version of a package in the checkout. */
  checkoutVersion: (packageName: string) => Promise<string>
  tagExists: (tag: string) => Promise<boolean>
  log?: (line: string) => void
}
export const planReleases: (options: PlanOptions) => Promise<PlannedRelease[]>

/** Throws a ReleaseError with the reason `not-private` for the first package that is not private. */
export const checkPrivate: (wishemFolder: string) => Promise<number>

export interface MadeRelease extends PlannedRelease {
  title: string
  commit: string
  /** The folder `<out>/<tag>`. */
  folder: string
  /** The file names to upload, in order. The last one is `SHA256SUMS`. */
  files: readonly string[]
}

export interface MakeOptions {
  out: string
  commit: string
  repo: string
  log?: (line: string) => void
}
export const makeRelease: (release: PlannedRelease, options: MakeOptions) => Promise<MadeRelease>

export const releaseNotes: (release: PlannedRelease, values: { commit: string; repo: string }) => Promise<string>

export interface GhResult {
  code: number
  stdout: string
  stderr: string
}
export type Gh = (args: readonly string[]) => Promise<GhResult>

export const publishRelease: (
  release: MadeRelease,
  options: { gh: Gh; repo: string; dryRun?: boolean; log?: (line: string) => void },
) => Promise<'published' | 'exists' | 'dry-run'>

export type ReleaseErrorReason =
  'usage' | 'published-packages' | 'version' | 'not-private' | 'exists' | 'check' | 'gh' | 'stopped'
export class ReleaseError extends Error {
  readonly reason: ReleaseErrorReason
  readonly lines: readonly string[]
}
```

`<out>/<tag>/release.json` holds `MadeRelease` without `folder`. `src/cli.ts` maps the reason `usage` to exit code 2 and each other reason to exit code 1.

## Examples

`plan` after the merge of a Version Packages pull request:

```
$ export PUBLISHED_PACKAGES='[{"name":"@thrashplay/farwatch","version":"0.1.6"},{"name":"@thrashplay/wishem-hub","version":"0.2.0"},{"name":"@thrashplay/wishem-sample-product","version":"0.2.0"},{"name":"@thrashplay/wishem-workbench-archive","version":"0.2.0"}]'
$ node nodejs/wishem/release/bin/wishem-release.js plan
wishem-release: wishem-workbench-v0.2.0 is new
wishem-release: wishem-sample-product-v0.2.0 is new
[{"unit":"workbench","version":"0.2.0","tag":"wishem-workbench-v0.2.0"},{"unit":"sample-product","version":"0.2.0","tag":"wishem-sample-product-v0.2.0"}]
```

`plan` when the releases by hand exist:

```
$ PUBLISHED_PACKAGES='[{"name":"@thrashplay/wishem-workbench-archive","version":"0.1.0"},{"name":"@thrashplay/wishem-sample-product","version":"0.1.0"}]' \
    node nodejs/wishem/release/bin/wishem-release.js plan
wishem-release: wishem-workbench-v0.1.0 exists. No release.
wishem-release: wishem-sample-product-v0.1.0 exists. No release.
[]
```

`make` and `publish`:

```
$ node nodejs/wishem/release/bin/wishem-release.js make --releases "$RELEASES" --out .wishem-release
wishem-release: 19 Wishem packages are private
wishem: archive at /home/runner/work/opus/opus/.wishem-release/.wishem-workbench-v0.2.0.staging-3f9a1c/wishem-workbench-0.2.0.tgz
wishem-release: check of wishem-workbench-v0.2.0: npm install ok, wishem ok
wishem-release: wishem-workbench-v0.2.0 at .wishem-release/wishem-workbench-v0.2.0
wishem: Godot pack at /home/runner/work/opus/opus/.wishem-release/.wishem-sample-product-v0.2.0.staging-b07d2e/sample-product/godot/product.pck
wishem: build at /home/runner/work/opus/opus/.wishem-release/.wishem-sample-product-v0.2.0.staging-b07d2e/sample-product
wishem: archive at /home/runner/work/opus/opus/.wishem-release/.wishem-sample-product-v0.2.0.staging-b07d2e/sample-product.tar.gz
wishem-release: check of wishem-sample-product-v0.2.0: node run.mjs ok
wishem-release: wishem-sample-product-v0.2.0 at .wishem-release/wishem-sample-product-v0.2.0
$ node nodejs/wishem/release/bin/wishem-release.js publish --from .wishem-release
wishem-release: draft wishem-workbench-v0.2.0 with 2 files
wishem-release: published https://github.com/twin-digital/opus/releases/tag/wishem-workbench-v0.2.0
wishem-release: draft wishem-sample-product-v0.2.0 with 2 files
wishem-release: published https://github.com/twin-digital/opus/releases/tag/wishem-sample-product-v0.2.0
```

Error cases:

```
$ node nodejs/wishem/release/bin/wishem-release.js make --releases "$RELEASES" --out .wishem-release
wishem-release: @thrashplay/wishem-hub is not private. A release needs each Wishem package to be private.
$ echo $?
1
$ PUBLISHED_PACKAGES='[{"name":"@thrashplay/wishem-workbench-archive","version":"0.3.0"}]' node nodejs/wishem/release/bin/wishem-release.js plan
wishem-release: the checkout has @thrashplay/wishem-workbench-archive 0.2.0, not 0.3.0
$ echo $?
1
$ node nodejs/wishem/release/bin/wishem-release.js plan
wishem-release: PUBLISHED_PACKAGES is not set
usage: wishem-release plan [--github-output <file>]
       wishem-release make --releases <json> --out <folder>
       wishem-release publish --from <folder> [--dry-run]
$ echo $?
2
```

## UI

The change adds no user interface and changes no screen. No style guide entry changes.

## Failure Modes

| Failure                                                  | Result                                                                                       | Recovery                                                                        |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| The publish of changesets fails                          | `published` is not `true`; the release workflow does not run                                 | The next CI run of `main` publishes, and the release follows                    |
| The tag exists (a release by hand, or an earlier run)    | `plan` and `publish` skip the unit with a line; no change                                    | None needed                                                                     |
| The checkout version differs from the published version  | `plan` names the package and the two versions, exit code 1; no release                       | Find why the commit differs; make the release by hand from the published commit |
| A Wishem package is not private                          | `make` names it, writes no file, exit code 1                                                 | Make the package private, merge, and run the job again                          |
| A Wishem package is not built, or a build fails          | The line of the writer or of the builder, exit code 1; no release                            | Correct the fault on `main`; run the job again                                  |
| Docker or the Godot image build fails, or is slow        | The line of the Godot export, exit code 1, or the job limit of 60 minutes; no release        | Run the job again; #614 (a cache of the Godot image)                            |
| No network, or the npm registry fails, in the check      | The check line, exit code 1; no release                                                      | Run the job again                                                               |
| `node run.mjs` does not print the page line in its limit | The check line, exit code 1; the group is killed; no release                                 | Correct the fault on `main`                                                     |
| The job is stopped during `make`                         | The staging folder is removed; the runner is removed anyway                                  | Run the job again                                                               |
| An upload fails, or an asset has a different size        | `publish` deletes the draft, exit code 1; no published release                               | Run the job again; `publish` starts again at step 2                             |
| The job is stopped between the draft and the publish     | A draft stays; it is not visible to a designer and has no tag                                | The next run deletes it in step 2                                               |
| A person makes the tag between the check and the publish | The second check of step 5 finds it; `publish` deletes the draft and prints the tag line     | None needed                                                                     |
| Two CI runs of `main` at the same time                   | `ci.yaml` puts the runs of `main` in a queue (`concurrency`), so they do not run in parallel | None needed                                                                     |
| The token has no `contents: write`                       | `gh release create` fails; the draft does not exist; exit code 1                             | Correct the permissions of the workflow                                         |

`plan` and `make` change nothing on GitHub. `publish` is idempotent through the check of the tag. No step removes a folder by a path in a variable outside a temporary folder that the same run made.

## Package Impact

| Package                         | Published or private | Bump  | Why                                                                          |
| ------------------------------- | -------------------- | ----- | ---------------------------------------------------------------------------- |
| `@thrashplay/wishem-release`    | private              | minor | New package: the command `wishem-release` with `plan`, `make`, and `publish` |
| `@thrashplay/wishem-docs-check` | private              | patch | `release` in `devDependencies`, for the check of the architecture document   |

The READMEs of `workbench-archive` and `product-build` change, but no file of `src/` changes, so they get no bump. The `fixed` group changes no package code. It changes the next version of each Wishem package, and the Version Packages pull request shows it. No package is published to npm. No change is breaking.

The changesets of the implementation, one for each distinct change:

1. `@thrashplay/wishem-release` minor: "New package: the release command of Wishem, which makes the GitHub prereleases of the workbench and of the sample product for each Wishem version."
2. `@thrashplay/wishem-docs-check` patch: "The check of the architecture document covers `release`."
3. Empty: "A new Wishem version on `main` makes the prereleases of the workbench and of the sample product in CI."
4. Empty: "All Wishem packages have one version."

The commit of this plan touches no package. It gets one empty changeset: "The plan of the CI release of Wishem (#550)."

## Open bugs and issues of the same files or behavior

The search of the open issues with the label `app:wishem` on 2026-11-28 found no open issue of the type `Bug`. These open issues of other types touch the same files or behavior:

- **#849** (Task): the Minor findings of change 544. M7 (the limit `BUILD_MS` of the Godot test can be too short for a cold image build in CI) is the same risk as the Godot pack in the release job. This change gives the job its own limit of 60 minutes and measures the Godot export in Task 2. It does not change `godot.ui.test.ts`. M10 (no test reads `package.json` of the archive) is not fixed here. The install check of D8 runs the installed `wishem`, but it does not read `package.json`.
- **#614** (Task): a cache of the Godot image for the job `ui-tests`. The release job builds the same image. This change adds no cache. A cache from #614 can serve both jobs later.
- **#834** (Task): the stage folder of a stopped Godot export. A stopped release job can leave the folder on the runner. The runner is removed after the job, so the release job needs no fix. #834 stays open.
- **#847** (Feature): `npm-shrinkwrap.json` in the workbench archive. The release job uses the archive writer with no change, so a later shrinkwrap is in each CI release with no change to `release`.
- **#848** (Feature): defaults of the project for `wishem build`. Not touched. The release job gives each option.
- **#502** (Task): CI performance and stability. The release job runs only when a Wishem version is published, so a pull request run does not get longer.

## Overlaps

- **#454 (the Version Packages pull request).** When it merges, changesets makes a tag and a GitHub release for each Wishem package. With D2, each Wishem package gets the same version. When the version is `0.1.0`, the tags `wishem-workbench-v0.1.0` and `wishem-sample-product-v0.1.0` exist, so the release job makes no release (see Migration Plan).
- **#543 and #544 (merged).** The release units, the file names, the tag forms, the notes, and the checks come from their release steps and from the comments on #550.

## The test guide

The results are the results after the change. The command `wishem-release` does not exist on `main` now. The results of the archive writer and of `wishem build`, which exist on `main`, are from the specifications `wishem/distribution/workbench-archive` and `wishem/distribution/product-build` and from the READMEs, not from a run in this plan. Run each step from the root of the worktree after `pnpm install`. Step 4 needs the network. Steps 4 and 9 need Docker. Step 10 needs a fork of the repository in your own GitHub account and `gh` that is logged in to that account.

1. Build:

   ```bash
   pnpm build --filter "@thrashplay/wishem-release..."
   R="node nodejs/wishem/release/bin/wishem-release.js"
   V=$(node -p "require('./nodejs/wishem/workbench-archive/package.json').version")
   ```

   Result: exit code 0. `V` is the version of the checkout (`0.0.0` before #454 merges).

2. A publish with no Wishem version:

   ```bash
   PUBLISHED_PACKAGES='[{"name":"@thrashplay/farwatch","version":"0.1.6"}]' $R plan; echo $?
   ```

   Result: `wishem-release: no Wishem version in this publish`, then `[]`, then `0`.

3. A version whose releases exist (this reads GitHub and changes nothing):

   ```bash
   PUBLISHED_PACKAGES='[{"name":"@thrashplay/wishem-workbench-archive","version":"0.1.0"},{"name":"@thrashplay/wishem-sample-product","version":"0.1.0"}]' \
     $R plan
   ```

   Result: before #454 merges, `wishem-release: the checkout has @thrashplay/wishem-workbench-archive 0.0.0, not 0.1.0` and exit code 1. After #454 merges: the two lines `... exists. No release.` and `[]`.

4. Plan and make the releases of the checkout version:

   ```bash
   export PUBLISHED_PACKAGES="[{\"name\":\"@thrashplay/wishem-workbench-archive\",\"version\":\"$V\"},{\"name\":\"@thrashplay/wishem-sample-product\",\"version\":\"$V\"}]"
   RELEASES=$($R plan)
   OUT=$(mktemp -d)
   $R make --releases "$RELEASES" --out "$OUT"
   ls "$OUT"/*; (cd "$OUT/wishem-workbench-v$V" && sha256sum -c SHA256SUMS)
   ```

   Result: `RELEASES` names the two tags. `make` prints the lines of "Examples" with the version `$V` and ends with exit code 0. `$OUT` holds only the folders `wishem-workbench-v$V` and `wishem-sample-product-v$V`, with no staging folder. Each folder holds its files, `SHA256SUMS`, `notes.md`, and `release.json`. `sha256sum -c` prints `wishem-workbench-$V.tgz: OK`.

5. Read the notes: `cat "$OUT/wishem-workbench-v$V/notes.md"`. Result: the install command with `https://github.com/twin-digital/opus/releases/download/wishem-workbench-v$V/wishem-workbench-$V.tgz`, the short commit of `git rev-parse --short HEAD`, the link to the designer guide, and `All rights reserved.`

6. Make again into the same folder: `$R make --releases "$RELEASES" --out "$OUT"; echo $?`. Result: `wishem-release: <OUT>/wishem-workbench-v$V exists`, then `1`. The files of step 4 do not change.

7. A package that is not private: in `nodejs/wishem/hub/package.json`, set `"private": false`. Run `$R make --releases "$RELEASES" --out "$(mktemp -d)"; echo $?`. Result: `wishem-release: @thrashplay/wishem-hub is not private. A release needs each Wishem package to be private.`, then `1`, and the new folder is empty. Set `"private": true` again. Run the same command. Result: exit code 0. `git status --short` shows no change.

8. A dry run: `$R publish --from "$OUT" --dry-run`. Result: for each release, the line of the tag check, the `gh release create <tag> --draft --prerelease --target <commit> --title ...` command with the files, and the `gh release edit <tag> --draft=false` command. Exit code 0. `gh release list --limit 5` shows no new release.

9. A signal during `make`: `WISHEM_RELEASE_TEST_HOLD=1 $R make --releases "$RELEASES" --out "$(mktemp -d)"`. Result: the line `wishem-release: hold`. Press Ctrl+C. Result: the line `wishem-release: stopped`, exit code 1, the folder of `--out` is empty, and `pgrep -f run.mjs` prints nothing.

10. A real publish into your fork (your fork has the commit of the checkout after `git push`):

    ```bash
    GITHUB_REPOSITORY=<you>/opus $R make --releases "$RELEASES" --out "$(mktemp -d)" # writes the notes for the fork
    GH_REPO=<you>/opus $R publish --from <that folder>
    npm install --global --prefix "$(mktemp -d)" https://github.com/<you>/opus/releases/download/wishem-workbench-v$V/wishem-workbench-$V.tgz
    ```

    Result: the two `published` lines. `gh release view wishem-workbench-v$V -R <you>/opus --json isPrerelease,isDraft,assets` shows `isPrerelease: true`, `isDraft: false`, and the two assets. npm ends with exit code 0, and `wishem` of that prefix prints the four usage lines. Run the same `publish` again. Result: the two lines `... exists. No release.`, and exit code 0. Then remove the test releases and tags of the fork with `gh release delete <tag> -R <you>/opus --cleanup-tag --yes`.

11. After the permission of the owner and the merge, at the first merge of a Version Packages pull request with a new Wishem version: open the CI run of `main`. Result: the jobs `publish`, `wishem-release / plan`, and `wishem-release / release` pass. `gh release view wishem-workbench-v<version>` shows a prerelease with `wishem-workbench-<version>.tgz` and `SHA256SUMS`. Install from its URL as in step 10. Run the failed or finished job again from the GitHub page. Result: `plan` prints the two `exists` lines, and the `release` job does not run.

Automated tests of these steps (Tasks 1 to 3), in `release/`:

- Unit tests (vitest), `src/**/*.test.ts`: the units, `planReleases` (no Wishem version, an existing tag, a different checkout version, a bad JSON), `checkPrivate`, `releaseNotes` (D7, against the notes of the release by hand), the order of the `gh` calls of `publishRelease` with a fake `Gh` (published, exists, a failed upload deletes the draft, a size that differs deletes the draft, an old draft is deleted first, a tag that appears before step 5), and the parse of the options of the CLI.
- `tests/release.guide.test.ts` (`node --test`, real processes): steps 2, 4 (the workbench unit only), 5, 6, 7, 8, and 9. `plan` gets a fake `gh` through `WISHEM_RELEASE_GH`: a script in `tests/fixtures/` that writes its arguments to a file and answers from a table in the environment. `publish` runs with the same fake `gh`, for the published path and for a failed upload.
- `tests/godot.ui.test.ts` (`node --test`, Docker): step 4 for the sample product unit.
- `tests/workflow.test.ts` (vitest): reads `.github/workflows/wishem-release.yaml` and `publish.yaml` with `yaml` and checks the scenario "The permissions of the workflow" and the `if:` of the job in `publish.yaml`.

Steps 3, 10, and 11 use GitHub and are for the final reviewer and the owner.

### Rules for the automated tests

- **Margin.** Each time limit is at least 3 times the expected time that the implementer measures. Each wait has its own limit, less than the timeout of the test: the npm install, the line of the page of `run.mjs`, the end after `SIGTERM`, and the line `wishem-release: hold`. Each test leaves no process behind on a pass or on a failure: it starts each `wishem-release` and each `run.mjs` in its own process group, and kills the group in an `after` hook.
- **Hold point.** Step 9 uses `WISHEM_RELEASE_TEST_HOLD=1`. Only the tests set it. `make` prints `wishem-release: hold` after it makes the staging folder and before it writes a file, and then waits for a signal. The test sends `SIGTERM` after the line. A delay or a poll is not a hold point.
- **Restored values.** Step 7 sets `"private": false` and then `true`. The test checks the refusal with `false`, and a pass with the restored `true`. The two values differ. The test restores the file in an `after` hook, also on a failure.
- **Ports.** `run.mjs` runs with `--port 0`. The change adds no fixed port, so the port table of `autonomous-flow.md` does not change.
- **Folders.** Each test makes its `--out` folder and each check folder in a new temporary folder outside the repository, and removes it in an `after` hook. A stopped run leaves no folder in the checkout.
- **GitHub.** No automated test calls GitHub. The fake `gh` is the only `gh` of the tests.
- **Length.** Under `heavy.mjs`, a command of an agent ends after 140 seconds. If one test file takes longer, the implementer divides it into files that each make their own release folder.
- **Break the code.** For each test with real processes, the implementer breaks the code on purpose (for example, `publish` makes the draft a prerelease before it compares the assets, or `make` skips the npm check), shows that the test fails, and restores the code. The report gives the failing run.

## Risks / Trade-offs

- [`fixed` does not accept a glob] → Task 4 checks it with `pnpm exec changeset status --verbose`. If it fails, the group names each package, and a unit test of `release` checks that each Wishem package is in the group.
- [The Godot image build in the release job takes long] → the job has a limit of 60 minutes. Task 2 measures the export. #614 can add a cache.
- [The install check runs the install scripts of third-party packages in a job that has `contents: write`] → no step that installs has a token in its environment, and the checkout has `persist-credentials: false`. This is the pattern of `release-assets`.
- [`gh release view` or `gh release edit` does not find a draft by its tag name] → Task 3 checks the draft path in a fork (test guide step 10) before Task 4. If `gh` does not find it, `publish` uses the ID of the release from the API.
- [A release depends on a merge of the Version Packages pull request, which is not merged often] → the owner merges it when a release is wanted. The release by hand with `wishem-release` stays possible.
- [The changesets releases of each Wishem package (17 or more for each version) fill the list of the releases] → not changed here (Q6). The Wishem prereleases have a short tag that a search finds.
- [The workflow runs only on `main`, so a fault in it shows only after a merge] → the logic is in `release` with tests. `tests/workflow.test.ts` checks the file. The fork run of step 10 proves the publish.

## Migration Plan

1. The owner answers the open questions and gives permission. The implementation is not scheduled before collaborators test a few releases by hand.
2. The implementation pull request adds `release`, the workflow, the job in `publish.yaml`, the `fixed` group, and the documents.
3. When #454 merges with the version `0.1.0`, the tags of the releases by hand exist, so the release job makes no release. The first CI release is the next Wishem version.
4. Rollback: remove the job `wishem-release` from `publish.yaml`. The releases that exist do not change. The release by hand with `wishem-release` stays possible.

## Open questions

These questions are for the owner. The lead agent makes the Question issues.

- **Q1. What makes a release?** Recommendation: the publish of changesets in the CI run of `main` (the merge of the Version Packages pull request). Alternatives: each push to `main` for each missing tag; a manual start; a tag that a person pushes. See D1.
- **Q2. What is the Wishem version?** Recommendation: one version for all Wishem packages, with a `fixed` group in `.changeset/config.json`. Alternatives: the version of each release package; a version file. See D2.
- **Q3. Which tag and which kind of release?** Recommendation: `wishem-workbench-v<version>` and `wishem-sample-product-v<version>`, as prereleases. Alternatives: one release `wishem-v<version>`; the releases of changesets with the `release-assets` hook. See D3.
- **Q4. Which releases?** Recommendation: the workbench and the sample product with the page and the Godot pack. Alternatives: the workbench only; the sample product with no Godot pack. See D4.
- **Q5. Permission for the files outside `nodejs/wishem/`.** The implementation adds `.github/workflows/wishem-release.yaml` and changes `.github/workflows/publish.yaml`, `.changeset/config.json`, and `docs/CICD.md`. When can the implementation start, and after how many releases by hand that collaborators tested?
- **Q6. The changesets releases of the Wishem packages.** Each new version makes one GitHub release (not a prerelease) for each Wishem package, for example `@thrashplay/wishem-hub@0.1.0`. Recommendation: keep them, because `privatePackages.tag` is one setting for the whole repository. Alternative: `privatePackages.tag: false` in `.changeset/config.json`. That setting also removes the tags and the releases of each other private package of the repository.
