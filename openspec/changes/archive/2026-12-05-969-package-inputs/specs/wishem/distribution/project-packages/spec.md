## MODIFIED Requirements

### Requirement: The options of an install

Each install of the workbench SHALL have the options `--ignore-scripts`, `--ignore-pnpmfile`, `--no-frozen-lockfile`, `--prefer-offline`, `--pm-on-fail=ignore`, `--config.confirm-modules-purge=false`, `--fetch-retries=1`, `--fetch-retry-mintimeout=1000`, `--fetch-retry-maxtimeout=1000`, `--reporter=append-only`, and `--config.minimum-release-age-strict=true`.

#### Scenario: A packageManager field that names a different pnpm

- **WHEN** a person adds `"packageManager": "pnpm@10.0.0"` to `product/package.json`, and starts the workbench
- **THEN** the install runs with the pinned pnpm and downloads no pnpm

#### Scenario: A pnpmfile of the project

- **WHEN** the project has a `.pnpmfile.mjs` that writes a marker file, and the designer starts the workbench
- **THEN** the install ends with exit code 0, and the marker file does not exist

#### Scenario: The variable CI

- **WHEN** the workbench process has `CI=true`, a person added a dependency to `product/package.json`, and the workbench starts
- **THEN** the install ends with exit code 0, and `pnpm-lock.yaml` names the dependency

#### Scenario: A version younger than 24 hours at the start

- **WHEN** `product/package.json` has a dependency whose only version has a publish time of now in the registry, and the designer starts the workbench
- **THEN** pnpm refuses the version without a change of `pnpm-workspace.yaml`: the install ends with exit code 1 and a line with `ERR_PNPM_NO_MATURE_MATCHING_VERSION`, no `minimumReleaseAgeExclude` entry exists, and the workbench starts

### Requirement: A failed install does not stop the workbench

For the install at the start with an exit code that is not 0, the workbench SHALL print each of the last 20 lines of the output of pnpm that are not empty as `wishem: pnpm: <line>`, and then `wishem: warning: the install of the packages failed (exit code <code>). The workbench starts with the packages that node_modules holds.` In each case of this requirement, the workbench SHALL then start. An install while the workbench runs prints its own last sentence (`wishem/workbench/package-state`).

#### Scenario: A start with no network

- **WHEN** `product/package.json` has a dependency that is not in the store, the registry cannot be reached, and the designer starts the workbench
- **THEN** the terminal shows a line `wishem: pnpm: ` with `ERR_PNPM_META_FETCH_FAIL`, then the warning with `(exit code 1)`, and then the address of the page, within 30 seconds

### Requirement: The limit of an install

For the install at the start that does not end in 300 seconds, the workbench SHALL stop pnpm and print `wishem: warning: the install of the packages did not end in 300 seconds. The workbench starts with the packages that node_modules holds.` For a pnpm that does not start at the start, it SHALL print `wishem: warning: pnpm did not start: <message>. The workbench starts with the packages that node_modules holds.` In both cases, the workbench SHALL start.

#### Scenario: An install that does not end

- **WHEN** the test pnpm of `WISHEM_TEST_PNPM` holds the install and `WISHEM_TEST_INSTALL_LIMIT_MS` is `2000`
- **THEN** the terminal shows the warning of the limit with `2 seconds`, and the workbench starts
