# wishem/agent/package-tools Specification

## Purpose

Defines the tools `addPackage` and `removePackage` of the agent: the check of the arguments, the request that the designer must allow, the install, the result with the entry points and the types, and the limit of one call.

## Requirements

### Requirement: addPackage checks the arguments before any process starts

`addPackage` SHALL take `name`, `range`, and `side`. It SHALL refuse a name, a range, or a side that `packageNameProblem`, `rangeProblem`, or `sideProblem` of `@thrashplay/wishem-core` refuses, with that problem as the error, and SHALL then start no process and send no input. With no part `packages`, the error SHALL be `This workbench has no packages. Start it with wishem workbench in a project.`

#### Scenario: A name that is an option

- **WHEN** the agent calls `addPackage` with the name `--registry=http://evil`, the range `^1.0.0`, and the side `product`
- **THEN** the result is an error with the problem of the name, no pnpm process starts, and the record holds no input of the wish

### Requirement: addPackage reads the metadata of the package first

After the checks, `addPackage` SHALL get the metadata of the package from the pinned pnpm (`pnpm view <name>@<range> --json` in the root of the project): the version, `dist.unpackedSize`, the number of `dependencies`, and the install script. The version SHALL be the highest version of the range that is at least 24 hours old. A version that has no publish time in the metadata of the package counts as at least 24 hours old, because the pinned pnpm skips the age check for it; pnpm drops the full `time` map when one version has no entry. A package has an install script when the version has a `preinstall`, `install`, or `postinstall` script, `gypfile: true`, or `hasInstallScript: true`.

#### Scenario: The metadata of noise

- **WHEN** the local registry serves the fixture `noise` 1.0.0, and the agent calls `addPackage` for `noise` `^1.0.0` on the product
- **THEN** the request of the wish has the version `1.0.0`, the size that equals the sum of the file sizes of the fixture, 0 dependencies, and no install script

#### Scenario: A version that is too young for the install

- **WHEN** the local registry serves `mixed` 1.0.0 (old) and 1.1.0 (published now), and the agent calls `addPackage` for `mixed` `^1.0.0`
- **THEN** the request of the wish has the version `1.0.0`, and not 1.1.0

### Requirement: A metadata failure ends the tool with no request

When `pnpm view` fails, ends after 30 seconds, or gives no version, `addPackage` SHALL give the error `The workbench could not read <name>@<range> from the registry. <reason>` and SHALL send no input. When no version of the range is at least 24 hours old, the error SHALL be `No version of <name> in <range> is older than 24 hours, so the install refuses it. Ask for an older range.` The view SHALL run with no pnpmfile and no fetch retry.

#### Scenario: A package that the registry does not have

- **WHEN** the agent calls `addPackage` for `missing` `^1.0.0`
- **THEN** the result is an error that starts with `The workbench could not read missing@^1.0.0 from the registry.`, and the part `agent` has no request

#### Scenario: A version of today

- **WHEN** the agent calls `addPackage` for `fresh` `^1.0.0`, whose only version 1.0.0 was published now
- **THEN** the result is the error that no version is old enough, and no request waits

#### Scenario: No network

- **WHEN** the local registry is paused, and the agent calls `addPackage` for `noise` `^1.0.0`
- **THEN** the result is an error whose reason holds `ERR_PNPM_META_FETCH_FAIL`, it comes in less than 10 seconds, and no request waits

### Requirement: An add of a package with the same range needs no approval

When the side already has the package in `dependencies` with the same range, `addPackage` SHALL send no input and ask for no approval, and SHALL give `unchanged: true` with the version, the entry points, and the types of the installed package. When the side has the package with the same range after the designer allowed the request (a person added it by hand during the wait), `addPackage` SHALL send no `packages/add` and SHALL give the same result.

#### Scenario: The types of a package that the designer added

- **WHEN** the designer added `noise` `^1.0.0` to the product in the Packages panel, and the agent calls `addPackage` with the same arguments
- **THEN** the result has `unchanged: true`, the version `1.0.0`, and the entry points, and no request shows

#### Scenario: A hand edit during the wait

- **WHEN** a request waits, a person adds the same package with the same range in the Packages panel, and the designer then selects **Allow**
- **THEN** the result has `unchanged: true`, and the record holds no `packages/add` of the wish

### Requirement: addPackage asks the designer and waits for the answer

`addPackage` SHALL send `agent/ask` with the metadata through the port of the wish, and SHALL wait until the request is not `waiting`. When the request is `allowed`, it SHALL send `packages/add { name, range, side }` through the same port. When it is `denied`, `expired`, or `stopped`, it SHALL send no `packages/add`.

When the hub refuses `agent/ask`, the error SHALL be `The workbench refused the request. <problems>`. When the hub refuses `packages/add` or `packages/remove`, the error SHALL be `The store refused the change.` for an invalid input, or `The hub refused the change.` for a different reason, with one line for each problem. In both errors, the line of a problem SHALL be `- <message>`, or `- <message> (at <path>)` when the problem has a path. For each of these inputs, a hub that does not run SHALL give `The workbench is stopping, so the change was not made.`, and a source that is not permitted SHALL give `The wish session is closed.`

#### Scenario: Allow

- **WHEN** the agent calls `addPackage` for `noise` `^1.0.0` on the product, and the designer selects **Allow**
- **THEN** the record holds `packages/add` with the source of the wish after `agent/approve`, and `product/package.json` names `noise`

### Requirement: One call ends in about 4 minutes, and a second call joins the request

One call of `addPackage` SHALL end about 4 minutes after its start. When the request still waits, or the install still runs, the result SHALL be `pending` with its `stage` (`waiting` or `installing`), and no error. A call with the same name, range, and side as the open request SHALL join the wait or the install: no second `agent/ask`, no second `packages/add`, no refusal. The request SHALL expire 10 minutes after `agent/ask`; an install SHALL run to its own limit.

#### Scenario: The result pending while the designer has not answered

- **WHEN** the limit of a call is 300 ms, and the agent calls `addPackage` for `noise` `^1.0.0` with no answer
- **THEN** the result is not an error, its `structuredContent` is `{ ok: false, pending: true, stage: "waiting", seq, name, side }`, its text is `The person has not answered yet. Call addPackage again with the same input to keep waiting.`, and the request still waits

#### Scenario: Pending and join

- **WHEN** the limit of a call is 300 ms, the agent calls `addPackage` for `noise` `^1.0.0`, no answer comes, the first result is `pending`, the agent calls `addPackage` with the same input, and the designer then selects **Allow**
- **THEN** the record holds one `agent/ask` and one `packages/add`, and the second call gives the installed version

#### Scenario: A view that ends after the limit of a call

- **WHEN** the limit of a call is 300 ms, and the view of the registry ends after 300 ms
- **THEN** the result is `pending` with the stage `waiting`, the record holds one `agent/ask`, and the request waits

#### Scenario: Two calls with the same input at once

- **WHEN** the agent calls `addPackage` twice with the same input before the first call sent `agent/ask`, and the designer then selects **Allow**
- **THEN** both calls give the installed version, and the record holds one `agent/ask` and one `packages/add`

#### Scenario: The result pending while the install runs

- **WHEN** the limit of a call is 300 ms, the designer allows `noise`, and the install does not end in 300 ms
- **THEN** the result is not an error, its `stage` is `installing`, its text is `The install has not ended yet. Call addPackage again with the same input to keep waiting.`, and the install goes on

#### Scenario: A join of a running install

- **WHEN** a call gave `pending` with the stage `installing`, the agent calls `addPackage` with the same input, and the install then ends
- **THEN** the second call gives the installed version, and the record holds one `packages/add`

#### Scenario: The answer comes between two calls

- **WHEN** the first call gave `pending`, the designer selects **Deny**, and the agent then calls `addPackage` with the same input
- **THEN** the second call gives the error of a denial, and the record holds one `agent/ask`

#### Scenario: A different package while one waits

- **WHEN** a request for `noise` waits, and the agent calls `addPackage` for `png`
- **THEN** the result is the error `The workbench refused the request. - A package request waits for the designer. Wait for its answer.`

### Requirement: A denial goes back to the agent

The result of a request that is not allowed SHALL be an error with `answer` and the text: for `denied`, `The designer denied <name>. It was not added. Do not ask again in this wish. Say in your reply what needs it.`; for `expired`, `The designer did not answer in 10 minutes, so <name> was not added. Say in your reply what needs it.`; for `stopped`, the text of a closed session.

#### Scenario: Deny

- **WHEN** the agent calls `addPackage` for `with-script` and the designer selects **Deny**
- **THEN** the result is the error of a denial with `answer: "denied"`, no `packages/add` is in the record, and no install runs

### Requirement: addPackage waits for the install

After `packages/add`, `addPackage` SHALL wait until the part `packages` holds `installed` or `failed` from a report after the add, at most 360 seconds. `failed` SHALL give an error with the message and the lines of the install, and the add stays. The state `needed` from an input after the add (a hand edit) SHALL end the wait with an error. A package with an install script SHALL give the warning `The install script of <name> did not run. The package can fail.` An install that does not end in 360 seconds SHALL give the error `The install did not end in 360 seconds. The package stays in <side>/package.json.`

#### Scenario: A hand edit during the install

- **WHEN** the designer allows a package, and a person edits `package.json` of the side before the install ends
- **THEN** the result is the error `A person changed the package files during the install, so the install of <name> did not end for this add. Check the Packages panel.`, and the add stays

#### Scenario: A failed install

- **WHEN** the designer allows a package whose tarball the registry does not serve
- **THEN** the result is an error with `install: "failed"`, the message, and the lines, and `product/package.json` still names the package

### Requirement: The result of addPackage gives the entry points and the types

The result of an installed add SHALL hold `version` (the installed version), `entryPoints` (each subpath of `exports`, or `.` when the package has no `exports`, as an import specifier), the types file of each entry point that `checkScript` resolves (a path from the root of the project, or `null`), and `types`: `package`, `types-package`, or `none`.

#### Scenario: A package with its own types

- **WHEN** the designer allows the agent fixture `noise` (`installPackage` with `types: "index.d.ts"` that declares `step`)
- **THEN** the result has `entryPoints` `[{ "specifier": "noise", "types": "product/node_modules/noise/index.d.ts" }]` and `types: "package"`

#### Scenario: A package with no types

- **WHEN** the designer allows a package with no declaration file and no `@types` package
- **THEN** the result has `types: "none"`, each `types` of the entry points is `null`, and the text says to add `@types/<name>`, and that when no types package exists a script cannot import the package and the agent suggests a package that has types

### Requirement: The result of addPackage gives the text of the types

When the first entry point has a types file, the result SHALL hold `typesText`, the text of that file, cut to 16384 characters with the line `// The file has <n> more characters.` at the end of a cut text.

#### Scenario: A long declaration file

- **WHEN** the types file of the first entry point has 20000 characters
- **THEN** `typesText` holds the first 16384 characters and the line that names 3616 more characters

### Requirement: removePackage removes a package with no approval

`removePackage` SHALL take `name` and `side`, check them as `addPackage` does, and send `packages/remove` through the port of the wish with no request. It SHALL give the error `The <side> has no package <name>.` when neither `dependencies` nor `devDependencies` of the side names it. It SHALL wait for the install at most 360 seconds, and SHALL give no `pending` result. `failed` SHALL give an error with the message and the lines of the install. A second call cannot join the wait, because the side no longer names the package. An install that does not end in 360 seconds SHALL give the error `The install did not end in 360 seconds. <name> is removed from <side>/package.json.` A hand edit during the install SHALL give the error `A person changed the package files during the install, so the install of <name> did not end for this removal. Check the Packages panel.`

#### Scenario: A removal

- **WHEN** the product has `noise`, and the agent calls `removePackage` for `noise` on the product
- **THEN** the record holds `packages/remove` with the source of the wish, no request shows, and the result has `install: "installed"`

### Requirement: removePackage names the scripts that import the package

The result of `removePackage` SHALL hold `warnings`: one line `<path> imports <name>. It fails to load after Stop and Run, or after a restart of the workbench.` for each script of the side whose code imports the package (`packageImports` of `@thrashplay/wishem-scripts`), in the order of the paths.

#### Scenario: A script imports the package

- **WHEN** `scripts/Count.ts` of the product imports `noise`, and the agent removes `noise` from the product
- **THEN** the warnings hold the line of `scripts/Count.ts`

### Requirement: The package tools send no name to a shell

The tools SHALL start no process other than the pinned pnpm with the arguments `view`, `<name>@<range>`, `--json`, `--config.ignore-pnpmfile=true`, and `--config.fetch-retries=0` (a second `view` of `<name>@<version>` with the same options is permitted), with no shell. The name and the range SHALL pass the checks of `core` before the start.

#### Scenario: The arguments of the view

- **WHEN** a test records the arguments of pnpm during `addPackage` for `noise` `^1.0.0`
- **THEN** the recorded arguments are `view`, `noise@^1.0.0`, `--json`, `--config.ignore-pnpmfile=true`, and `--config.fetch-retries=0`

#### Scenario: A pnpmfile of the project

- **WHEN** the root of the project has a `.pnpmfile.mjs` that writes a marker file, and `addPackage` reads the metadata of a package
- **THEN** the marker file does not exist after the call
