# Design

## Context

See `proposal.md` (Why, and the conditions of the owner) for the motivation.

These facts are from `main` at 563e5f41. Each one was read in the repository or on GitHub on 2026-11-28.

- Two releases exist. The lead agent made both by hand with `gh release create`. `wishem-sample-product-v0.1.0` is a prerelease with `sample-product.tar.gz` (the product build of the sample product with the page and the Godot pack), on the commit cafc9ae1. `wishem-workbench-v0.1.0` is a prerelease with `wishem-workbench-0.1.0.tgz`, on the commit 563e5f41. The notes of each one give the install or the run steps, the commit, and the notice. The steps are in "Release steps" of `workbench-archive/README.md` and of `product-build/README.md`.
- `docs/designer-guide.md` gives the install command with the URL `https://github.com/twin-digital/opus/releases/download/wishem-workbench-v0.1.0/wishem-workbench-0.1.0.tgz`.
- Each Wishem package has the version `0.0.0` on `main`. The Version Packages pull request (#454) is open since 2026-11-03. It gives `0.1.0` to 17 Wishem packages. It does not name `workbench-archive` yet, because GitHub updated it before #846 merged.
- `.changeset/config.json` has `privatePackages: { version: true, tag: true }` and no Wishem group. So each Wishem package has its own version, and the publish of changesets makes a tag `<name>@<version>` and a GitHub release (not a prerelease) for each private package that gets a new version. The releases of the private package `@thrashplay/farwatch` (for example `@thrashplay/farwatch@0.1.5`) show this.
- `ci.yaml` calls `publish.yaml` on a push to `main` after `lint-build-test`. The `publish` job runs `changesets/action`. Its output `publishedPackages` is the list of `{ name, version }` that the run released, private packages too. The jobs `release-assets-matrix` and `release-assets` already use this output: a package with a `release-assets` script gets its files on the release `<name>@<version>`.
- `ci.yaml` has `concurrency` with `cancel-in-progress` only for pull requests. GitHub keeps one running and one pending run in a group. A newer push to `main` cancels the pending run, not the running run.
- `docs/CICD.md` gives the rules for a new workflow: credentials only in the push-to-`main` CI run through `workflow_call`, never behind `workflow_run`; event values reach `run:` through `env:`; no `tags:` filter on `ci.yaml`.
- The archive writer is `writeWorkbenchArchive({ version, out })` of `workbench-archive`. The product builder is `buildProduct(options)` of `product-build`. The Godot pack needs Docker. The `ubuntu-latest` runner has Docker and `gh`. `renderer-godot/docker/Dockerfile` pins the Godot version with `ARG GODOT_VERSION=4.7.2`.
- `pnpm install` runs the install scripts of a third-party package only when `allowBuilds` in `pnpm-workspace.yaml` names it. `npm install` of the workbench archive has no such list.
- The default turbo inputs of `test` are `src/**`, `package.json`, and the vitest and tsconfig files. `@thrashplay/wishem-product-build#test:ui` and `@thrashplay/wishem-workbench-archive#test:ui` in `turbo.json` add `$TURBO_ROOT$` inputs for the files outside their folders.
- Under `nodejs/wishem/docs/flow-scripts/heavy.mjs`, a command of an agent ends after 140 seconds.
- The lead agent must not change `.github/workflows/`, `.changeset/config.json`, or `docs/CICD.md` without the permission of the owner (`docs/autonomous-flow.md`, "Where a change is permitted"). The owner permits changes to the Wishem entries of `turbo.json`.

## Goals / Non-Goals

**Goals:**

- Each new Wishem version on `main` makes the two prereleases of the releases by hand, with the same tag form, the same file names, and notes of the same form.
- A release is never published with a missing file, and an existing release never changes.
- The files of each release are checked as the release steps by hand check them: an install with npm and a run of the product build.
- A release refuses to run when a Wishem package is not private.
- Only the publish job has `contents: write`. No third-party install script runs in the publish job.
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

**Recommendation: the publish of changesets in the CI run of `main`.** A release is made when `publishedPackages` of the `publish` job names `@thrashplay/wishem-workbench-archive` or `@thrashplay/wishem-sample-product`. This is the moment when the Version Packages pull request merges. It is the "Wishem version changes on `main`" of the issue. It uses the output that `release-assets` already uses, and it runs only after the checks of that commit pass. A release then waits for a merge of the Version Packages pull request. #454 is open since 2026-11-03.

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

(**Unverified**: that `fixed` of `@changesets/config` accepts the glob `@thrashplay/wishem-*`. Task 4 checks it with `pnpm exec changeset status`. If the glob is not accepted, the group names each Wishem package, and `src/fixed-group.test.ts` checks that each Wishem package is in the group.)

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

- `plan [--repo <owner/name>] [--github-output <file>]` reads `PUBLISHED_PACKAGES` (the JSON of `publishedPackages`), selects the release units, checks that each version is a semantic version, checks that the version of the checkout is the published version, and skips each unit whose tag exists in the repository. It prints the plan as JSON on stdout and its lines on stderr.
- `make --releases <json> --out <dir> [--repo <owner/name>] [--install-ms <n>] [--page-ms <n>] [--stop-ms <n>]` checks that each Wishem package is private, writes the files of each planned release, checks them, and writes `<dir>/<tag>/release.json` and `<dir>/<tag>/notes.md`.
- `publish --from <dir> [--expect <json>] [--dry-run]` publishes each release folder of `<dir>` to the repository of its `release.json`.

The repository of `plan` and `make` is `--repo`, else `GITHUB_REPOSITORY`, else `twin-digital/opus`. `make` writes it into `release.json`. `publish` takes it only from `release.json`.

Alternatives: a script in `workbench-archive` (it would then depend on `product-build` for the sample product, and the archive package would hold CI code); `run:` blocks of shell in the workflow (no unit test, and a fault shows only in CI); the `release-assets` hook (see D3).

The dependencies of `release`: `workbench-archive` (`writeWorkbenchArchive`), `product-build` (`buildProduct`), `sample-product` (the model folder, the product code, and the React views), and `renderer-godot` (the folder of the Godot views and the Dockerfile). The package goes into the layer "Checks and releases" with `docs-check` and `workbench-archive`. It holds no construct and starts no hub.

The default `Gh` runs the command of `WISHEM_RELEASE_GH` (default `gh`) with `execa` and an argument list. It uses no shell. A value from `PUBLISHED_PACKAGES` goes into a tag, a file name, or a path only after the semantic version check.

### D6. The release units

Each unit is a constant of `release`. No other unit exists.

| Unit             | Package of the version                 | Tag                                | Title                             | Files                                          |
| ---------------- | -------------------------------------- | ---------------------------------- | --------------------------------- | ---------------------------------------------- |
| `workbench`      | `@thrashplay/wishem-workbench-archive` | `wishem-workbench-v<version>`      | `Wishem workbench <version>`      | `wishem-workbench-<version>.tgz`, `SHA256SUMS` |
| `sample-product` | `@thrashplay/wishem-sample-product`    | `wishem-sample-product-v<version>` | `Wishem sample product <version>` | `sample-product.tar.gz`, `SHA256SUMS`          |

The sample product build uses the options of the release by hand: `--product-code @thrashplay/wishem-sample-product`, the React views of `sample-product/views/react`, the Godot views of `renderer-godot/godot/views`, `--name sample-product`, and `--step-ms 500`. `SHA256SUMS` has the form of `sha256sum`, as `upload-release-assets.js` writes it.

### D7. The notes

The notes are two templates in `release/notes/` (`workbench.md` and `sample-product.md`), with the text of the notes of the releases by hand. `make` replaces `{version}`, `{commit}` (the short commit), `{repo}`, `{tag}`, and `{godot}`. `{repo}` is the repository of `make` (D5). `{godot}` is the value of `ARG GODOT_VERSION` in `renderer-godot/docker/Dockerfile`. The install command of the workbench notes is `npm install -g https://github.com/{repo}/releases/download/{tag}/wishem-workbench-{version}.tgz`. A unit test compares the notes of `workbench` for `0.1.0` at 563e5f41 with the notes of the release by hand `wishem-workbench-v0.1.0`, and the notes of `sample-product` for `0.1.0` at cafc9ae1 with the notes of `wishem-sample-product-v0.1.0`, each except the first line.

### D8. The checks before a publish

`make` writes each release in a staging folder `<out>/.<tag>.staging-<hex>` and renames it to `<out>/<tag>` only after the checks pass. A stop or a failure removes the staging folder.

- **Private packages.** Before it writes a file, `make` reads each `nodejs/wishem/*/package.json` (the workspace packages of the folder) and refuses a package that does not have `"private": true`. This is the condition of the owner in #545 (question 3).
- **Workbench.** `make` installs the archive with `npm install --global --prefix <tmp> <archive>` in a new temporary folder outside the checkout, runs `<tmp>/bin/wishem`, and expects exit code 2 and the four usage lines. It removes the folder.
- **Sample product.** `make` extracts the archive in a new temporary folder, runs `node run.mjs --port 0` in its own process group, waits for the line `wishem: page at`, sends `SIGTERM`, and expects exit code 0. It kills the group and removes the folder in a `finally` block.

Each check has its own time limit. The CLI defaults are 300 seconds for the install (`--install-ms`), 60 seconds for the line of the page (`--page-ms`), and 15 seconds for the end (`--stop-ms`). The CI workflow uses the defaults. The tests give smaller limits. Task 2 measures each time and keeps each limit at least 3 times the measured time.

`make` starts npm and `run.mjs` each in its own process group. On `SIGINT` or `SIGTERM`, `make` sends `SIGTERM` to each live group, then `SIGKILL` after the stop limit, removes the staging folder, prints `wishem-release: stopped`, and ends with exit code 1.

The check of a download from GitHub is the comparison of D9 step 4: the size and the SHA-256 digest of each asset of the draft against `SHA256SUMS`. `publish` does not download the assets after the publish, because a published release must not change, so a fault found then has no automatic recovery. The owner installs from the public URL in test guide step 11.

### D9. The publish: a draft first, and no change to an existing release

`publish` reads each `<from>/<tag>/release.json`. Before it calls GitHub, it refuses (reason `check`) a folder whose files do not agree with its `SHA256SUMS`. It also refuses (reason `check`) a folder whose name is not the `tag` of its `release.json`, and a file name in `release.json` that is not one of the expected names of the release unit (the constants of D2). A file name with a path part, a leading `-`, or a `#` suffix is not an expected name. The `SHA256SUMS` check covers damage in transport only (see "Risks / Trade-offs"). With `--expect <json>`, it refuses (reason `check`) a folder whose tag is not in the JSON, and a tag of the JSON with no folder. It refuses (reason `usage`) when `GH_REPO` is set and is not the `repo` of `release.json`, and when `GITHUB_SHA` is set and is not the `commit` of `release.json`. Each `gh release` call has `-R <repo>`. Each `gh api` call uses `repos/<repo>/...`.

For each release, `publish`:

1. Checks the tag with `gh api repos/<repo>/git/matching-refs/tags/<tag>` and an exact match. When it exists, it prints `wishem-release: <tag> exists. No release.` and goes to the next release.
2. Lists the releases with `gh api --paginate repos/<repo>/releases`, and deletes each draft whose `tag_name` is `<tag>` with `gh api --method DELETE repos/<repo>/releases/<id>`. A stopped run can leave one.
3. Runs `gh release create <tag> -R <repo> --draft --prerelease --target <commit> --title <title> --notes-file notes.md <files>`. Then it lists the releases again and reads the `id` of the one draft whose `tag_name` is `<tag>`.
4. Reads the draft with `gh api repos/<repo>/releases/<id>` and compares the name, the size, and the `digest` of each asset with the files and `SHA256SUMS`.
5. Checks the tag again (step 1). Then it runs `gh api --method PATCH repos/<repo>/releases/<id> -F draft=false`. GitHub makes the tag on `<commit>` at this step.

After step 2, each call uses the `id` of the release, not its tag name. When step 3, 4, or 5 fails, `publish` deletes the draft by its `id` (when it has one), prints the reason, and ends with exit code 1. A draft has no tag, so the delete removes no tag. The environment variable `WISHEM_RELEASE_GH` gives the path of `gh` (default `gh`). Only the tests set it.

The publish is idempotent: a second run finds each published tag in step 1 and changes nothing. A release that was not published is made again from step 2.

(**Unverified**: that the API gives `digest` (`sha256:<hex>`) for each asset of a draft. Task 3.4 checks it in a fork. When the field is missing, `publish` compares the size only and prints `wishem-release: no digest for <file>`.)

### D10. The workflow

`.github/workflows/wishem-release.yaml` (new) has three jobs. `plan` reads GitHub. `make` builds, makes, and checks the files with a read token, and uploads them as an artifact. `publish` has `contents: write`. It starts from a new checkout, builds only `release`, downloads the artifact, and runs `publish`. It runs no `npm install` of the archive and no Docker.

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
  make:
    needs: plan
    if: needs.plan.outputs.has-releases == 'true'
    runs-on: ubuntu-latest
    timeout-minutes: 60
    permissions:
      contents: read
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
        run: node nodejs/wishem/release/bin/wishem-release.js make --releases "$RELEASES" --out "$RUNNER_TEMP/wishem-release"
      - uses: actions/upload-artifact@<the SHA pin of ci.yaml> # v7.0.2
        with:
          name: wishem-release
          path: ${{ runner.temp }}/wishem-release
          if-no-files-found: error
          retention-days: 7
          overwrite: true
  publish:
    needs: [plan, make]
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@<the SHA pin of publish.yaml> # v7.0.1
        with:
          persist-credentials: false
      - uses: ./.github/actions/setup
      - run: pnpm exec turbo run build --filter @thrashplay/wishem-release
      - uses: actions/download-artifact@<the SHA pin of the v7 release> # v7.x.y
        with:
          name: wishem-release
          path: ${{ runner.temp }}/wishem-release
      - name: Publish
        env:
          RELEASES: ${{ needs.plan.outputs.releases }}
          GH_REPO: ${{ github.repository }}
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: node nodejs/wishem/release/bin/wishem-release.js publish --from "$RUNNER_TEMP/wishem-release" --expect "$RELEASES"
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
- The `plan` and `make` jobs have `contents: read`. Only the `publish` job has `contents: write`. In the `publish` job, the only install is `pnpm install` of the setup action, which runs only the install scripts that `allowBuilds` names. The `uses:` steps get `github.token` as a default input. Only the `Publish` step has `GH_TOKEN` in its environment.
- A script of a third-party package that the check installs in the `make` job cannot change the code that the `publish` job runs, because the `publish` job builds `release` from a new checkout. It can also rewrite the files, `SHA256SUMS`, and `release.json` of the artifact, because it runs as the same user (see "Risks / Trade-offs").
- `ci.yaml` pins `actions/upload-artifact` as a full commit SHA with the version in a comment. The implementer pins `actions/download-artifact` the same way: a full commit SHA of a v7 release, read from the GitHub API at the time of the implementation, with the version in a comment.
- `GH_REPO` in the `Publish` step makes `publish` refuse a `release.json` of a different repository. `GITHUB_SHA` is set by GitHub, so `publish` refuses a `release.json` of a different commit.
- The release uses `GITHUB_TOKEN`, not the App token. A release that `GITHUB_TOKEN` makes starts no other workflow, and no workflow needs to start.
- `ci.yaml` does not change. Its `publish` job gives the ceiling `contents: write`. The calls are ci → publish → wishem-release, three levels. GitHub permits four.
- A failed `wishem-release` job does not change the result of the `publish` job, the npm publish, or the images.

Alternatives: one job that makes and publishes (the write token is then in a job that runs third-party install scripts); the jobs inline in `publish.yaml` (the Wishem steps then mix with the steps of the other products); a job in `ci.yaml` (it needs a new output of `publish.yaml`, and `ci.yaml` changes); a workflow with its own `push` trigger (`docs/CICD.md` forbids credentials outside the CI run).

### D11. The documents

- `release/README.md`: the commands, the units, the checks, the exit codes, and the release by hand with the same commands. The release by hand uses `--out "$(mktemp -d)"`, so it leaves no folder in the checkout.
- `workbench-archive/README.md` and `product-build/README.md`: "Release steps" says that the workflow makes each release when the Wishem version changes, and links to `release/README.md` for a release by hand.
- `docs/autonomous-flow.md` (line 131): a release of Wishem is a prerelease that the release workflow makes. The lead agent makes one by hand only when the workflow fails, with `wishem-release`.
- `docs/designer-guide.md`, "Install a new version": the list of the workbench releases is at `https://github.com/twin-digital/opus/releases?q=wishem-workbench`.
- `docs/roadmap.md`: #550 in the row of A6.
- `docs/CICD.md`: a row for `wishem-release.yaml` in the table of the workflows, and a section under "Publish" (with the owner's permission). The section says that a pull request that changes `wishem-release.yaml` or the Wishem group of `.changeset/config.json` also changes a file of `nodejs/wishem/release/`, so that `--affected` runs `src/workflow.test.ts` (see Q7).
- `nodejs/wishem/CLAUDE.md`: a line for `release` in "Packages".
- The architecture document: see the two diagrams below.

### D12. The turbo inputs of the tests of `release`

The tests of `release` read files outside `src/`. Each one is an input in `turbo.json`, so that a change to the file makes turbo run the test again.

- `@thrashplay/wishem-release#test` (Task 1): the default inputs of `test`, plus `notes/**`, `$TURBO_ROOT$/nodejs/wishem/*/package.json`, and `$TURBO_ROOT$/nodejs/wishem/renderer-godot/docker/Dockerfile`. Task 4 adds `$TURBO_ROOT$/.github/workflows/publish.yaml`, `$TURBO_ROOT$/.github/workflows/wishem-release.yaml`, and `$TURBO_ROOT$/.changeset/config.json`.
- `@thrashplay/wishem-release#test:ui` (Task 2): `dependsOn` `upstream-sources`, `^build`, and `build`; the inputs of `@thrashplay/wishem-product-build#test:ui`, plus `bin/**`, `notes/**`, and the inputs of `@thrashplay/wishem-workbench-archive#test:ui`; the `passThroughEnv` of the Docker variables.

The script `test:ui` of `release` is `node --test tests/*.guide.test.ts tests/*.ui.test.ts`, as in `workbench-archive`. The script `test` is `opus-test` (vitest), which `pnpm sync` writes.

(**Unverified**: whether `turbo run test --affected` selects `release` when a pull request changes only a file outside `nodejs/wishem/release/`, such as `wishem-release.yaml`. Task 4.5 checks it with `pnpm exec turbo run test --affected --dry=json` on a branch that changes only that file. See Q7.)

## C4 system context diagram after the change

New: a relationship from Wishem to "GitHub releases" with the label "Makes the prereleases [GitHub API, HTTPS]", and a relationship from Wishem to "npm registry" with the label "Gets the third-party packages [npm, HTTPS]" (the install check of the release workflow). Changed: the card of "GitHub releases" says that it holds the workbench archive and the product builds. The other elements do not change.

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
  wishem -->|Gets the third-party packages<br/>npm, HTTPS| npm
```

## C4 container diagram after the change

New: the release workflow (Node.js, in GitHub Actions, as the jobs `plan`, `make`, and `publish`), and the external systems "GitHub releases" and "npm registry", with the relationships "Writes [file system]" to the workbench archive and to the product build, "Starts [Docker]" to the Godot export, "Gets the third-party packages [npm, HTTPS]" to the npm registry, and "Makes the prereleases [GitHub API, HTTPS]" to GitHub releases. Changed: the row of the archive writer says that the lead agent runs it only for a release by hand. The release workflow imports `writeWorkbenchArchive` and `buildProduct`, so it has no relationship to the archive writer or to the Wishem command process (the rule "A relationship is an import"). The three jobs are one container, because they run the same command of one package. The table row names the jobs. The other containers and relationships do not change. The diagram shows them in short form.

```mermaid
flowchart TB
  designer([Designer])
  enduser([End user])
  ghr[GitHub releases<br/>External system]
  npmr[npm registry<br/>External system]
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
    rel[Release workflow<br/>Node.js, GitHub Actions]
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
  rel -->|Gets the third-party packages<br/>npm, HTTPS| npmr
  rel -->|Makes the prereleases<br/>GitHub API, HTTPS| ghr
```

Table rows after the change (new or changed):

| Element          | Type                               | Responsibility                                                                                                                                                                                                                                                                                                                                     |
| ---------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release workflow | Container: Node.js, GitHub Actions | Runs `wishem-release` in the CI run of `main` after a new Wishem version, in the jobs `plan`, `make`, and `publish`. `make` writes the workbench archive and the product build of the sample product (`workbench-archive`, `product-build`) and checks them with a read token. `publish` makes the prereleases. It is the only job that can write. |
| Archive writer   | Container: Node.js                 | Copies the run-time Wishem packages of the checkout, builds `start.js` of `workbench-app`, and writes the workbench archive with its notices. The lead agent runs it only for a release by hand.                                                                                                                                                   |
| GitHub releases  | External system                    | Holds the workbench archive and the product builds. The designer downloads the workbench archive with npm.                                                                                                                                                                                                                                         |
| npm registry     | External system                    | Gives the third-party packages to the designer and to the install check of the release workflow.                                                                                                                                                                                                                                                   |

The package dependency view gets the card of `release` in the layer "Checks and releases", with arrows to `workbench-archive`, `product-build`, `sample-product`, and `renderer-godot`, and a new arrow in the dev line of `docs-check`. `render.mjs` writes it. The component diagrams, the dynamic diagram, and the entity diagram do not change.

## Main flow

```mermaid
sequenceDiagram
  participant CI as ci.yaml (push to main)
  participant P as publish.yaml: publish
  participant WP as wishem-release: plan
  participant WM as wishem-release: make
  participant WU as wishem-release: publish
  participant D as Docker
  participant N as npm registry
  participant A as Artifact store
  participant G as GitHub API
  CI->>P: after lint-build-test
  P->>P: changesets publish (Version Packages merged)
  P-->>WP: publishedPackages
  WP->>G: tag wishem-workbench-v0.2.0 exists? (read token)
  G-->>WP: no
  WP-->>WM: releases (JSON)
  WM->>WM: check that each Wishem package is private
  WM->>WM: writeWorkbenchArchive, buildProduct
  WM->>D: export the Godot pack
  WM->>N: npm install of the archive (check)
  WM->>WM: node run.mjs --port 0 (check)
  WM->>A: upload the release folders
  WU->>A: download the release folders (new checkout)
  WU->>WU: SHA256SUMS, --expect, GH_REPO, GITHUB_SHA
  WU->>G: delete old drafts, create draft, upload files (GH_TOKEN)
  WU->>G: read the draft by its id, compare size and digest
  WU->>G: tag exists? then PATCH draft=false
  Note over WM,G: Error paths
  WM--xWM: a check fails: no artifact, no publish job, exit 1
  WU--xWU: a file differs from SHA256SUMS: no request to G, exit 1
  WU->>G: an upload fails: delete the draft, exit 1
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

/**
 * Reads the `package.json` of each folder of `wishemFolder` and gives their count.
 * Throws a ReleaseError with the reason `not-private` for the first package that is not private.
 */
export const checkPrivate: (wishemFolder: string) => Promise<number>

export interface MadeRelease extends PlannedRelease {
  title: string
  commit: string
  /** The repository of the release, as `<owner>/<name>`. */
  repo: string
  /** The folder `<out>/<tag>`. */
  folder: string
  /** The file names to upload, in order. The last one is `SHA256SUMS`. */
  files: readonly string[]
}

export interface CheckLimits {
  installMs: number
  pageMs: number
  stopMs: number
}

export interface MakeOptions {
  out: string
  commit: string
  repo: string
  /** The CLI defaults are 300000, 60000, and 15000. */
  limits?: CheckLimits
  log?: (line: string) => void
}
export const makeRelease: (release: PlannedRelease, options: MakeOptions) => Promise<MadeRelease>

export const releaseNotes: (
  release: PlannedRelease,
  values: { commit: string; repo: string; godot: string },
) => Promise<string>

export interface GhResult {
  code: number
  stdout: string
  stderr: string
}
export type Gh = (args: readonly string[]) => Promise<GhResult>

export const publishRelease: (
  release: MadeRelease,
  options: { gh: Gh; dryRun?: boolean; log?: (line: string) => void },
) => Promise<'published' | 'exists' | 'dry-run'>

export type ReleaseErrorReason =
  'usage' | 'published-packages' | 'version' | 'not-private' | 'exists' | 'check' | 'gh' | 'stopped'
export class ReleaseError extends Error {
  readonly reason: ReleaseErrorReason
  readonly lines: readonly string[]
}
```

`<out>/<tag>/release.json` holds `MadeRelease` without `folder`. `publishRelease` takes the repository from `release.repo`. `src/cli.ts` maps the reason `usage` to exit code 2 and each other reason to exit code 1.

The environment variables that only the tests set: `WISHEM_RELEASE_GH` (the path of `gh`), `WISHEM_RELEASE_TEST_HOLD` (`staging` or `check`, see "Rules for the automated tests"), and `WISHEM_RELEASE_TEST_BUILD` (the path of a `sample-product.tar.gz` that the sample product unit uses in place of `buildProduct`).

```mermaid
classDiagram
  class PublishedPackage {
    name: string
    version: string
  }
  class PlannedRelease {
    unit: ReleaseUnit
    version: string
    tag: string
  }
  class MadeRelease {
    title: string
    commit: string
    repo: string
    folder: string
    files: string[]
  }
  class ReleaseUnitEntry {
    packageName: string
    tag(version) string
    title(version) string
  }
  PlannedRelease <|-- MadeRelease
  PublishedPackage ..> PlannedRelease : planReleases
  ReleaseUnitEntry ..> PlannedRelease : RELEASE_UNITS
  PlannedRelease ..> MadeRelease : makeRelease
```

The lifecycle of a release:

```mermaid
stateDiagram-v2
  [*] --> Planned: plan, the tag does not exist
  [*] --> Skipped: plan, the tag exists
  Planned --> Staging: make writes the staging folder
  Staging --> Made: the checks pass, rename to out/tag
  Staging --> Removed: a check fails, or a signal
  Made --> Draft: publish, gh release create --draft
  Draft --> Published: the assets agree and the tag does not exist, draft=false
  Draft --> Deleted: an upload or a check fails, or the tag appears
  Draft --> Deleted: the next run, step 2
  Published --> [*]
  Skipped --> [*]
  Removed --> [*]
  Deleted --> [*]
```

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

`make` and `publish` (in CI, `$OUT` is `$RUNNER_TEMP/wishem-release`; `<n>` is the count of `nodejs/wishem/*/package.json`):

```
$ OUT=$(mktemp -d)
$ node nodejs/wishem/release/bin/wishem-release.js make --releases "$RELEASES" --out "$OUT"
wishem-release: <n> Wishem packages are private
wishem: archive at /tmp/tmp.k2Jd8/.wishem-workbench-v0.2.0.staging-3f9a1c/wishem-workbench-0.2.0.tgz
wishem-release: check of wishem-workbench-v0.2.0: npm install ok, wishem ok
wishem-release: wishem-workbench-v0.2.0 at /tmp/tmp.k2Jd8/wishem-workbench-v0.2.0
wishem: Godot pack at /tmp/tmp.k2Jd8/.wishem-sample-product-v0.2.0.staging-b07d2e/sample-product/godot/product.pck
wishem: build at /tmp/tmp.k2Jd8/.wishem-sample-product-v0.2.0.staging-b07d2e/sample-product
wishem: archive at /tmp/tmp.k2Jd8/.wishem-sample-product-v0.2.0.staging-b07d2e/sample-product.tar.gz
wishem-release: check of wishem-sample-product-v0.2.0: node run.mjs ok
wishem-release: wishem-sample-product-v0.2.0 at /tmp/tmp.k2Jd8/wishem-sample-product-v0.2.0
$ node nodejs/wishem/release/bin/wishem-release.js publish --from "$OUT"
wishem-release: draft wishem-workbench-v0.2.0 with 2 files
wishem-release: published https://github.com/twin-digital/opus/releases/tag/wishem-workbench-v0.2.0
wishem-release: draft wishem-sample-product-v0.2.0 with 2 files
wishem-release: published https://github.com/twin-digital/opus/releases/tag/wishem-sample-product-v0.2.0
```

Error cases:

```
$ node nodejs/wishem/release/bin/wishem-release.js make --releases "$RELEASES" --out "$(mktemp -d)"
wishem-release: @thrashplay/wishem-hub is not private. A release needs each Wishem package to be private.
$ echo $?
1
$ PUBLISHED_PACKAGES='[{"name":"@thrashplay/wishem-workbench-archive","version":"0.3.0"}]' node nodejs/wishem/release/bin/wishem-release.js plan
wishem-release: the checkout has @thrashplay/wishem-workbench-archive 0.2.0, not 0.3.0
$ echo $?
1
$ PUBLISHED_PACKAGES='[{"name":"@thrashplay/wishem-workbench-archive","version":"../x"}]' node nodejs/wishem/release/bin/wishem-release.js plan
wishem-release: PUBLISHED_PACKAGES has the version "../x" of @thrashplay/wishem-workbench-archive, which is not a semantic version
$ echo $?
1
$ GH_REPO=someone/opus node nodejs/wishem/release/bin/wishem-release.js publish --from "$OUT"
wishem-release: GH_REPO is someone/opus, but wishem-workbench-v0.2.0 is for twin-digital/opus
$ echo $?
2
$ node nodejs/wishem/release/bin/wishem-release.js publish --from "$OUT" --expect '[{"unit":"workbench","version":"0.2.0","tag":"wishem-workbench-v0.2.0"}]'
wishem-release: wishem-sample-product-v0.2.0 is not in the plan
$ echo $?
1
$ node nodejs/wishem/release/bin/wishem-release.js plan
wishem-release: PUBLISHED_PACKAGES is not set
usage: wishem-release plan [--repo <owner/name>] [--github-output <file>]
       wishem-release make --releases <json> --out <folder> [--repo <owner/name>] [--install-ms <n>] [--page-ms <n>] [--stop-ms <n>]
       wishem-release publish --from <folder> [--expect <json>] [--dry-run]
$ echo $?
2
```

## UI

The change adds no user interface and changes no screen. No style guide entry changes.

## Failure Modes

| Failure                                                                           | Result                                                                                                                    | Recovery                                                                                                         |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| The publish of changesets fails before it makes the tags                          | `published` is not `true`; the release workflow does not run                                                              | The next CI run of `main` publishes, and the release follows                                                     |
| The publish of changesets fails after it made the tags of the Wishem packages     | The release workflow does not run; the next run of `main` finds the tags and publishes nothing, so no CI release follows  | The lead agent makes the release by hand with `wishem-release` from the commit of the tags (`release/README.md`) |
| A newer push to `main` cancels the pending run of the Version Packages merge      | The newer run publishes the version, and the release is made from the newer commit                                        | None needed; the notes give the commit of the release                                                            |
| The tag exists (a release by hand, or an earlier run)                             | `plan` and `publish` skip the unit with a line; no change                                                                 | None needed                                                                                                      |
| A version of `PUBLISHED_PACKAGES` is not a semantic version                       | `plan` names it, reason `published-packages`, exit code 1; no release                                                     | Find why the publish gave the value                                                                              |
| The checkout version differs from the published version                           | `plan` names the package and the two versions, exit code 1; no release                                                    | Find why the commit differs; make the release by hand from the published commit                                  |
| A Wishem package is not private                                                   | `make` names it, writes no file, exit code 1                                                                              | Make the package private, merge, and run the job again                                                           |
| A Wishem package is not built, or a build fails                                   | The line of the writer or of the builder, exit code 1; no release                                                         | Correct the fault on `main`; run the job again                                                                   |
| Docker or the Godot image build fails, or is slow                                 | The line of the Godot export, exit code 1, or the job limit of 60 minutes; no release                                     | Run the job again; #614 (a cache of the Godot image)                                                             |
| No network, or the npm registry fails, in the check                               | The check line, exit code 1; no release                                                                                   | Run the job again                                                                                                |
| `node run.mjs` does not print the page line in its limit                          | The check line, exit code 1; the group is killed; no release                                                              | Correct the fault on `main`                                                                                      |
| The job is stopped during `make`                                                  | `make` kills each child group, removes the staging folder, prints `wishem-release: stopped`; the runner is removed anyway | Run the job again                                                                                                |
| The upload or the download of the artifact fails                                  | The `make` job or the `publish` job fails; no request to GitHub releases                                                  | Run the failed jobs again; `make` uploads with `overwrite: true`                                                 |
| A file of the artifact differs from its `SHA256SUMS`, or a tag is not in the plan | `publish` names the file or the tag, reason `check`, exit code 1, before a call to GitHub                                 | Run the job again; if it repeats, find what changed the files                                                    |
| `GH_REPO` or `GITHUB_SHA` differs from `release.json`                             | `publish` names the two values, exit code 2, before a call to GitHub                                                      | Make the release folder again for the correct repository and commit                                              |
| An upload fails, or an asset has a different size or digest                       | `publish` deletes the draft, exit code 1; no published release                                                            | Run the job again; `publish` starts again at step 2                                                              |
| The job is stopped between the draft and the publish                              | A draft stays; it is not visible to a designer and has no tag                                                             | The next run deletes it in step 2                                                                                |
| A person makes the tag between the check and the publish                          | The second check of step 5 finds it; `publish` deletes the draft and prints the tag line                                  | None needed                                                                                                      |
| Two CI runs of `main` at the same time                                            | `ci.yaml` does not run two runs of `main` in parallel (`concurrency`)                                                     | None needed                                                                                                      |
| The token has no `contents: write`                                                | `gh release create` fails; the draft does not exist; exit code 1                                                          | Correct the permissions of the workflow                                                                          |

`plan` and `make` change nothing on GitHub. `publish` is idempotent through the check of the tag. No step removes a folder by a path in a variable outside a temporary folder that the same run made.

## Package Impact

| Package                         | Published or private | Bump  | Why                                                                          |
| ------------------------------- | -------------------- | ----- | ---------------------------------------------------------------------------- |
| `@thrashplay/wishem-release`    | private              | minor | New package: the command `wishem-release` with `plan`, `make`, and `publish` |
| `@thrashplay/wishem-docs-check` | private              | patch | `release` in `devDependencies`, for the check of the architecture document   |

The READMEs of `workbench-archive` and `product-build` change, but no file of `src/` changes, so they get no bump. The `fixed` group changes no package code. It changes the next version of each Wishem package, and the Version Packages pull request shows it. The Wishem entries of `turbo.json` change no package code. No package is published to npm. No change is breaking.

The changesets of the implementation, one for each distinct change. `wishem-release` has three subcommands that a person uses separately, so the package gets a "New package" changeset and one changeset for each subcommand:

1. `@thrashplay/wishem-release` minor (Task 1): "New package: the release command of Wishem, `wishem-release`."
2. `@thrashplay/wishem-release` minor (Task 1): "`wishem-release plan` gives the Wishem releases of a publish of changesets, and skips each release whose tag exists."
3. `@thrashplay/wishem-docs-check` patch (Task 1): "The check of the architecture document covers `release`."
4. `@thrashplay/wishem-release` minor (Task 2): "`wishem-release make` writes and checks the files and the notes of each release."
5. `@thrashplay/wishem-release` minor (Task 3): "`wishem-release publish` makes each release as a draft, checks its files, and then sets `draft=false`."
6. Empty (Task 4): "A new Wishem version on `main` makes the prereleases of the workbench and of the sample product in CI."
7. Empty (Task 4): "All Wishem packages have one version."

The commit of this plan touches no package. It gets one empty changeset: "The plan of the CI release of Wishem (#550)."

## Open bugs and issues of the same files or behavior

The search of the open issues with the label `app:wishem` on 2026-11-28 found no open issue of the type `Bug`. These open issues of other types touch the same files or behavior:

- **#849** (Task): the Minor findings of change 544. M7 (the limit `BUILD_MS` of the Godot test can be too short for a cold image build in CI) is the same risk as the Godot pack in the release workflow. This change gives the `make` job its own limit of 60 minutes and measures the Godot export in Task 2. It does not change `godot.ui.test.ts` of `product-build`. M10 (no test reads `package.json` of the archive) is not fixed here. The install check of D8 runs the installed `wishem`, but it does not read `package.json`.
- **#614** (Task): a cache of the Godot image for the job `ui-tests`. The `make` job builds the same image. This change adds no cache. A cache from #614 can serve both jobs later.
- **#834** (Task): the stage folder of a stopped Godot export. A stopped `make` job can leave the folder on the runner. The runner is removed after the job, so the release workflow needs no fix. #834 stays open.
- **#847** (Feature): `npm-shrinkwrap.json` in the workbench archive. The release workflow uses the archive writer with no change, so a later shrinkwrap is in each CI release with no change to `release`.
- **#848** (Feature): defaults of the project for `wishem build`. Not touched. The release workflow gives each option.
- **#502** (Task): CI performance and stability. The release workflow runs only when a Wishem version is published. But `test:ui` of `release` runs in the job `ui-tests` (`turbo run test:ui --affected`, limit of 20 minutes) for each pull request that changes `release`, `workbench-archive`, `product-build`, `sample-product`, `renderer-godot`, or a dependency of them. That adds one Godot export and one npm install of the archive to that job. The Godot image build is a Docker cache hit when the tests of `product-build` or `renderer-godot` built the same image earlier in the same job. Task 2 measures the added time and writes it in the report. A product build fixture in place of the Godot export of `godot.ui.test.ts` is rejected: the export with the options of D6 is what the test proves.

## Overlaps

- **#454 (the Version Packages pull request).** When it merges, changesets makes a tag and a GitHub release for each Wishem package. With D2, each Wishem package gets the same version. When the version is `0.1.0`, the tags `wishem-workbench-v0.1.0` and `wishem-sample-product-v0.1.0` exist, so the release workflow makes no release (see Migration Plan).
- **#543 and #544 (merged).** The release units, the file names, the tag forms, the notes, and the checks come from their release steps and from the comments on #550.

## The test guide

The results are the results after the change. The command `wishem-release` does not exist on `main` now. The results of the archive writer and of `wishem build`, which exist on `main`, are from the specifications `wishem/distribution/workbench-archive` and `wishem/distribution/product-build` and from the READMEs, not from a run in this plan. Run each step from the root of the worktree after `pnpm install`. Steps 4, 7, and 9 need the network (the npm install of the check). Steps 4 and 9 need Docker. Step 10 needs a fork of the repository in your own GitHub account and `gh` that is logged in to that account.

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

   Result: `RELEASES` names the two tags. `make` prints the lines of "Examples" with the version `$V` and ends with exit code 0. `$OUT` holds only the folders `wishem-workbench-v$V` and `wishem-sample-product-v$V`, with no staging folder. Each folder holds its files, `SHA256SUMS`, `notes.md`, and `release.json`. `release.json` has `"repo":"twin-digital/opus"`. `sha256sum -c` prints `wishem-workbench-$V.tgz: OK`.

5. Read the notes: `cat "$OUT/wishem-workbench-v$V/notes.md"`. Result: the install command with `https://github.com/twin-digital/opus/releases/download/wishem-workbench-v$V/wishem-workbench-$V.tgz`, the short commit of `git rev-parse --short HEAD`, the link to the designer guide, and `All rights reserved.` `cat "$OUT/wishem-sample-product-v$V/notes.md"` names the Godot version of `ARG GODOT_VERSION` in `renderer-godot/docker/Dockerfile`.

6. Make again into the same folder: `$R make --releases "$RELEASES" --out "$OUT"; echo $?`. Result: `wishem-release: <OUT>/wishem-workbench-v$V exists`, then `1`. The files of step 4 do not change.

7. A package that is not private (the workbench unit only):

   ```bash
   WB=$(node -p "JSON.stringify(JSON.parse(process.argv[1]).filter((r) => r.unit === 'workbench'))" "$RELEASES")
   ```

   In `nodejs/wishem/hub/package.json`, set `"private": false`. Run `$R make --releases "$WB" --out "$(mktemp -d)"; echo $?`. Result: `wishem-release: @thrashplay/wishem-hub is not private. A release needs each Wishem package to be private.`, then `1`, and the new folder is empty. Set `"private": true` again. Run the same command. Result: exit code 0. `git status --short` shows no change.

8. A dry run: `$R publish --from "$OUT" --dry-run`. Result: for each release, the line of the tag check, the `gh release create <tag> -R twin-digital/opus --draft --prerelease --target <commit> --title ...` command with the files, and the `gh api --method PATCH repos/twin-digital/opus/releases/<id> -F draft=false` command, with `<id>` as the text `<id>`. Exit code 0. `gh release list -R twin-digital/opus --limit 5` shows no new release.

9. A signal during the check of the sample product:

   ```bash
   SP=$(node -p "JSON.stringify(JSON.parse(process.argv[1]).filter((r) => r.unit === 'sample-product'))" "$RELEASES")
   WISHEM_RELEASE_TEST_HOLD=check $R make --releases "$SP" --out "$(mktemp -d)"
   ```

   Result: after the Godot export, the line `wishem-release: hold check <pgid>`. Press Ctrl+C (`SIGINT`). Result: the line `wishem-release: stopped`, exit code 1, the folder of `--out` is empty, and `ps -o pid= -g <pgid>` prints nothing.

10. A real publish into your fork (your fork has the commit of the checkout after `git push`):

    ```bash
    FORK_OUT=$(mktemp -d)
    $R make --repo <you>/opus --releases "$RELEASES" --out "$FORK_OUT"
    $R publish --from "$FORK_OUT"
    npm install --global --prefix "$(mktemp -d)" https://github.com/<you>/opus/releases/download/wishem-workbench-v$V/wishem-workbench-$V.tgz
    ```

    Result: the two `published` lines. `gh release view wishem-workbench-v$V -R <you>/opus --json isPrerelease,isDraft,assets` shows `isPrerelease: true`, `isDraft: false`, and the two assets. `gh release list -R twin-digital/opus --limit 5` shows no new release. npm ends with exit code 0, and `wishem` of that prefix prints the four usage lines. Run the same `publish` again. Result: the two lines `... exists. No release.`, and exit code 0. Run `GH_REPO=twin-digital/opus $R publish --from "$FORK_OUT"`. Result: the `GH_REPO` line of "Examples" and exit code 2. Then remove the test releases and tags of the fork with `gh release delete <tag> -R <you>/opus --cleanup-tag --yes`.

11. After the permission of the owner and the merge, at the first merge of a Version Packages pull request with a new Wishem version: open the CI run of `main`. Result: the jobs `publish`, `wishem-release / plan`, `wishem-release / make`, and `wishem-release / publish` pass. `gh release view wishem-workbench-v<version>` shows a prerelease with `wishem-workbench-<version>.tgz` and `SHA256SUMS`. Install from its URL as in step 10. Run the failed or finished job again from the GitHub page. Result: `plan` prints the two `exists` lines, and the jobs `make` and `publish` do not run.

Automated tests of these steps (Tasks 1 to 4), in `release/`:

- Unit tests (vitest), `src/**/*.test.ts`: the units, `planReleases` (no Wishem version, an existing tag, a different checkout version, a bad JSON, a version that is not a semantic version), `checkPrivate`, `releaseNotes` (D7, against the notes of the releases by hand, and the Godot version of the Dockerfile), the order of the `gh` calls of `publishRelease` with a fake `Gh` (published, exists, a failed upload deletes the draft, a size or a digest that differs deletes the draft, an old draft is deleted first, a tag that appears before step 5, `-R <repo>` on each `gh release` call and `repos/<repo>` on each `gh api` call), the checks of `publish` before a call (`SHA256SUMS`, `--expect`, `GH_REPO`, `GITHUB_SHA`), and the parse of the options of the CLI.
- `src/workflow.test.ts` (vitest, Task 4): reads `.github/workflows/wishem-release.yaml` and `publish.yaml` with `yaml` and checks the scenario "The permissions of the workflow" and the `if:` of the job in `publish.yaml`.
- `src/fixed-group.test.ts` (vitest, Task 4): `.changeset/config.json` has a `fixed` group that covers each `nodejs/wishem/*/package.json` and no other package.
- `tests/release.guide.test.ts` (`node --test`, real processes): steps 2, 4 (the workbench unit only), 5, 6, 7, 8, and 9 (with the hold value `staging` for the workbench unit, and the hold value `check` with `WISHEM_RELEASE_TEST_BUILD`). `plan` gets a fake `gh` through `WISHEM_RELEASE_GH`: a script in `tests/fixtures/` that writes its arguments to a file and answers from a table in the environment. `publish` runs with the same fake `gh`, for the published path and for a failed upload.
- `tests/godot.ui.test.ts` (`node --test`, Docker): step 4 for the sample product unit.

Steps 3, 10, and 11 use GitHub and are for the final reviewer and the owner.

### Rules for the automated tests

- **Margin.** Each time limit is at least 3 times the expected time that the implementer measures. Each wait has its own limit, less than the timeout of its test: the npm install (`--install-ms`), the line of the page of `run.mjs` (`--page-ms`), the end after `SIGTERM` (`--stop-ms`), and each `hold` line. The timeouts: each test of `tests/release.guide.test.ts` has a timeout of 120 seconds, and the file ends in less than 140 seconds; `tests/godot.ui.test.ts` has a timeout of 130 seconds; each vitest test keeps the default timeout of `@twin-digital/vitest-config`. The guide tests pass `--install-ms`, `--page-ms`, and `--stop-ms` of 3 times the measured times, each below the timeout of its test. If a measured time times 3 is not below the timeout, the implementer divides the test file or reports it. Each test leaves no process behind on a pass or on a failure: it starts each `wishem-release` and each `run.mjs` in its own process group, and kills the group in an `after` hook.
- **Hold points.** Only the tests set `WISHEM_RELEASE_TEST_HOLD`. With `staging`, `make` prints `wishem-release: hold staging` after it makes the staging folder and before it writes a file, and then waits for a signal. With `check`, `make` prints `wishem-release: hold check <pgid>` after `run.mjs` of the sample product check prints its page line, and then waits for a signal. `<pgid>` is the process group of `run.mjs`. The test of `check` uses `WISHEM_RELEASE_TEST_BUILD` with a fixture `sample-product.tar.gz` that holds a small `run.mjs` that prints `wishem: page at http://127.0.0.1:<port>/` and waits, so it needs no Docker. For each hold value, the test sends `SIGTERM` in one test and `SIGINT` in a second test, after the hold line. It asserts the line `wishem-release: stopped`, exit code 1, no staging folder, and, for `check`, that `process.kill(-pgid, 0)` throws `ESRCH`. A delay or a poll is not a hold point.
- **Restored values.** Step 7 sets `"private": false` and then `true`. The test checks the refusal with `false`, and a pass with the restored `true`. The two values differ. The test restores the file in an `after` hook, also on a failure.
- **Ports.** `run.mjs` runs with `--port 0`. The change adds no fixed port, so the port table of `autonomous-flow.md` does not change.
- **Folders.** Each test makes its `--out` folder and each check folder in a new temporary folder outside the repository, and removes it in an `after` hook. A stopped run leaves no folder in the checkout.
- **GitHub.** No automated test calls GitHub. The fake `gh` is the only `gh` of the tests.
- **Turbo.** Each file outside `src/` that a test reads is an input of its turbo task (D12).
- **Break the code.** For each test with real processes, the implementer breaks the code on purpose (for example, `publish` sets `draft=false` before it compares the assets, `make` skips the npm check, or the signal handler does not kill the group of `run.mjs`), shows that the test fails, and restores the code. The report gives the failing run.

## Risks / Trade-offs

- [`fixed` does not accept a glob] → Task 4 checks it with `pnpm exec changeset status --verbose`. If it fails, the group names each package, and `src/fixed-group.test.ts` checks that each Wishem package is in the group.
- [The Godot image build in the `make` job takes long] → the job has a limit of 60 minutes. Task 2 measures the export. #614 can add a cache.
- [The install check runs the install scripts of third-party packages] → it runs in the `make` job, which has `contents: read` and no token in the environment of a `run:` step. The `publish` job builds `release` from a new checkout and runs no install of the archive. A script in the `make` job can also rewrite the files, `SHA256SUMS`, and `release.json`, and `publish` then publishes what it finds. The `SHA256SUMS` check in `publish` covers damage in transport only. It does not protect against a changed `make` job. The archive holds the same third-party packages that the designer installs, so the check adds no new source of code to the designer's install. The owner tests in step 11.
- [`gh` finds a release by its tag name, and a draft has no tag] → `publish` uses the `id` of the release from the API after step 2 (D9). Task 3.4 checks the path in a fork before Task 4.
- [A release depends on a merge of the Version Packages pull request, which is not merged often] → the owner merges it when a release is wanted. The release by hand with `wishem-release` stays possible.
- [The changesets releases of each Wishem package (17 or more for each version) fill the list of the releases] → not changed here (Q6). The Wishem prereleases have a short tag that a search finds.
- [The workflow runs only on `main`, so a fault in it shows only after a merge] → the logic is in `release` with tests. `src/workflow.test.ts` checks the file. The fork run of step 10 proves the publish.
- [`--affected` does not run `src/workflow.test.ts` for a pull request that changes only a workflow file] → D12 and Q7.

## Migration Plan

1. The owner answers the open questions and gives permission. The implementation is not scheduled before collaborators test a few releases by hand.
2. The implementation pull request adds `release`, the workflow, the job in `publish.yaml`, the `fixed` group, the Wishem entries of `turbo.json`, and the documents.
3. When #454 merges with the version `0.1.0`, the tags of the releases by hand exist, so the release workflow makes no release. The first CI release is the next Wishem version.
4. Rollback: remove the job `wishem-release` from `publish.yaml`. The releases that exist do not change. The release by hand with `wishem-release` stays possible.

## Open questions

These questions are for the owner. The lead agent makes the Question issues.

- **Q1. What makes a release?** Recommendation: the publish of changesets in the CI run of `main` (the merge of the Version Packages pull request). A release then waits for a merge of that pull request; #454 is open since 2026-11-03. Alternatives: each push to `main` for each missing tag; a manual start; a tag that a person pushes. See D1.
- **Q2. What is the Wishem version?** Recommendation: one version for all Wishem packages, with a `fixed` group in `.changeset/config.json`. Alternatives: the version of each release package; a version file. See D2.
- **Q3. Which tag and which kind of release?** Recommendation: `wishem-workbench-v<version>` and `wishem-sample-product-v<version>`, as prereleases. Alternatives: one release `wishem-v<version>`; the releases of changesets with the `release-assets` hook. See D3.
- **Q4. Which releases?** Recommendation: the workbench and the sample product with the page and the Godot pack. Alternatives: the workbench only; the sample product with no Godot pack. See D4.
- **Q5. When can the implementation start, with the permission for the files outside `nodejs/wishem/`?** The implementation adds `.github/workflows/wishem-release.yaml` and changes `.github/workflows/publish.yaml`, `.changeset/config.json`, and `docs/CICD.md`. Recommendation: start after two releases by hand, each tested by two collaborators, with the permission of the owner recorded on #550. Alternatives: start after one tested release by hand; start at a later milestone that the owner names; do not implement, and keep the release by hand with the documented steps.
- **Q6. The changesets releases of the Wishem packages.** Each new version makes one GitHub release (not a prerelease) for each Wishem package, for example `@thrashplay/wishem-hub@0.1.0`. Recommendation: keep them, because `privatePackages.tag` is one setting for the whole repository. Alternative: `privatePackages.tag: false` in `.changeset/config.json`. That setting also removes the tags and the releases of each other private package of the repository.
- **Q7. How does CI run the release tests for a change to a workflow file?** Only when Task 4.5 finds that `--affected` does not select `release` for such a change. Recommendation: a rule in `docs/CICD.md` that such a pull request also changes a file of `nodejs/wishem/release/`. Alternatives: a step in `merge-checks.yaml` that runs `turbo run test --filter @thrashplay/wishem-release` when a Wishem workflow file changes (a file outside `nodejs/wishem/`); a `globalDependencies` entry in `turbo.json` (it runs each test of the repository for each workflow change).
