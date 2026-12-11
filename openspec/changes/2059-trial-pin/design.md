# Design

## Context

- `nodejs/wishem/workbench-archive/scripts/write-archive.ts --version <v> --out <folder>` writes `wishem-workbench-<v>.tgz`. It needs a build of `@thrashplay/wishem...` first. The version must match `^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$`. A file that exists gives exit code 1.
- The usage of the installed launcher (`src/launcher/usage.ts`) has the line `wishem actions [<folder>] [--session <id>] [--json]`. The launcher prints the usage on stderr with exit code 2 when it gets no subcommand.
- `nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` runs one command in a slot. It ends a run after 140 seconds (exit 124), and exits 75 when it gets no slot in 100 seconds.
- `@thrashplay/wishem-trial-game` has `scripts/fresh-copy.ts` (thin CLI) over `src/project.ts` (`freshCopy`). This change uses the same form.

## Goals / Non-Goals

**Goals:**

- One command pins a trial: tag, build, install, record. One command checks a pin.
- Each run of one trial uses the same pin folder.

**Non-Goals:**

- No push of the tag. No change to `write-archive.ts` or to the launcher.
- No release of the archive. No change to the art judge or the run report (#2064).

## Decisions

### D1 The place and the command

`src/trial-pin.ts` holds `pinTrial` and `checkPin`. `src/index.ts` exports them. `scripts/trial-pin.ts` is the CLI, and the package script is `"trial-pin": "node scripts/trial-pin.ts"`. The repository root is `git rev-parse --show-toplevel` from the folder of the script. When the environment variable `WISHEM_TRIAL_PIN_REPO` is set, the CLI uses its value as the repository root. Only the tests set it. The usage does not name it. The folder of the pin must be absolute, because `pnpm --filter` runs the script in the package folder.

```
usage: trial-pin pin <trial> --out <folder> [--commit <ref>]
       trial-pin check <folder>
```

Alternative: a script in `workbench-archive`. Rejected: the pin serves only the trial, and the guide of the trial game documents it.

### D2 The names

- Tag: `wishem/trial/<trial>`, annotated, message `Wishem trial <trial>`.
- Version: `0.0.0-<trial>.g<commit12>`. The prefix `g` keeps the identifier alphanumeric. The installed version thus names the commit, and `checkPin` reads the commit from the install.
- Archive: `wishem-workbench-<version>.tgz` (the name that `write-archive.ts` gives).

### D3 The steps of `pinTrial`

1. Check the arguments (exit 2; the trial name matches `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`) and the folder (exit 1 when it exists and is not empty).
2. Commit: with no `--commit`, run `git fetch origin main` and use `origin/main`. Resolve with `git rev-parse --verify <ref>^{commit}`. A ref that does not resolve gives `trial-pin: <ref> is not a commit` and exit 1.
3. Tag check: `git rev-parse --verify --quiet refs/tags/<tag>^{commit}`. On a different commit, stop (spec). On the same commit, keep the tag and skip step 9.
4. Build worktree. `<main>` is the parent folder of `git rev-parse --path-format=absolute --git-common-dir` in the repository (the main checkout, also when the script runs in a linked worktree). `<build>` is `<main>/.claude/worktrees/trial-pin-<8 hex>`. Run `git check-ignore -q .claude/worktrees/trial-pin-<8 hex>` in `<main>`; exit not 0 gives `trial-pin: <build> is not ignored by git` and exit 1 (reason `build`), before any write. `git worktree add --detach <build> <commit>`. Run `pnpm store path` in `<main>` and in `<build>` (no slot); two different paths give `trial-pin: the build tree uses the pnpm store <b>, not <a>` and exit 1. Then `pnpm install --frozen-lockfile --prefer-offline` in `<build>` with `HUSKY=0` in its env (no slot).
5. Package list: `pnpm exec turbo run build --filter=@thrashplay/wishem... --dry=json` in `<build>`. Read `tasks[].package`, `tasks[].taskId`, and `tasks[].dependencies`. Order the build tasks so that each dependency is first.
6. For each package: `node <heavy> pnpm exec turbo run build --filter=<package> --only` in `<build>` (D4).
7. Staging folder `<out>.pin-<8 hex>`. `node <heavy> node nodejs/wishem/workbench-archive/scripts/write-archive.ts --version <version> --out <staging>` in `<build>` (D4).
8. `npm install --prefix <staging> --no-audit --no-fund <staging>/<archive>`. A fault gives `trial-pin: install failed (exit <code>)`.
9. `git tag -a <tag> -m "Wishem trial <trial>" <commit>` in the repository.
10. Take `builtAt` from `now()` after step 9. Write `<staging>/trial-pin.json` (D5) with the flag `wx`. Rename the staging folder to `<out>` (remove an empty `<out>` first).
11. Print `trial-pin: <trial> <commit> <sha256 of trial-pin.json>`.

`<heavy>` is `nodejs/wishem/docs/flow-scripts/heavy.mjs` of the repository that runs the script (not of the build tree), so the slots are the slots of the machine.

### D4 The heavy calls

`runHeavy(args, cwd)` runs `node <heavy> ...args`. Exit 0: done. Exit 75: run again, at most 40 calls in total. Exit 124, the 40th exit 75, or another code: `TrialPinError('build', 'trial-pin: build of <package> failed (exit <code>)')`. The archive step uses the name `archive` in place of a package name.

Each heavy call, and `pnpm install`, has a limit of 1,800,000 ms (30 minutes), because the slot wait of `heavy.mjs` is inside the call.

### D5 `trial-pin.json`

```json
{
  "trial": "asset-trial-1",
  "tag": "wishem/trial/asset-trial-1",
  "commit": "7cabdaff9e1c2d3b4a5f60718293a4b5c6d7e8f9",
  "version": "0.0.0-asset-trial-1.g7cabdaff9e1c",
  "archive": "wishem-workbench-0.0.0-asset-trial-1.g7cabdaff9e1c.tgz",
  "sha256": "<64 hex of the archive>",
  "builtAt": "2026-12-12T03:00:00.000Z",
  "bin": "node_modules/.bin/wishem"
}
```

The JSON is written with two spaces and a final newline. The `commit` field is the SHA of the pin. The line of the pin and of the check also gives the sha256 of the file.

### D6 `checkPin`

`checkPin(folder, { repo, run })` collects each fault, and does not stop at the first:

| Check                                                                                                    | Fault line                                                                          |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `trial-pin.json` exists and has each field of D5 as a string                                             | `trial-pin: <file> does not exist` / `trial-pin: <file> is not a pin record` (stop) |
| sha256 of `<folder>/<archive>`                                                                           | `trial-pin: <archive> has sha256 <new>, not <recorded>` (or `does not exist`)       |
| `version` of `node_modules/@thrashplay/wishem/package.json`                                              | `trial-pin: the installed workbench has version <v>, not <recorded>`                |
| `version` ends with `.g<commit12>`                                                                       | `trial-pin: version <v> does not name commit <commit>`                              |
| `git rev-parse --verify --quiet refs/tags/<tag>^{commit}` in `repo`                                      | `trial-pin: tag <tag> is on <sha>, not <commit>` (or `does not exist`)              |
| `node <folder>/node_modules/@thrashplay/wishem/bin/wishem.js` (no argument): stderr has `wishem actions` | `trial-pin: the installed workbench has no wishem actions`                          |

### D7 The cleanup

`pinTrial` holds its build worktree, its staging folder, and whether it made the tag. A `finally` block runs `git worktree remove --force <build>` (and `git worktree prune` only when that remove fails), and removes (on a fault) the staging folder, and the tag when the pin made it and did not finish. The CLI listens for `SIGINT` and `SIGTERM`: it aborts the `AbortSignal` of `pinTrial`, which kills the running child, waits for the cleanup, and ends with exit code 130 or 143. Each child runs with `spawn` (no shell) and the signal. When `hold` is set, `pinTrial` writes the file `hold` after `git worktree add` and before `pnpm install`, and then waits for the abort of its signal. Only a test sets it: the CLI passes the value of `WISHEM_TRIAL_PIN_HOLD`.

### D8 Testability

`pinTrial` and `checkPin` take `run?: Runner` (default: `spawn` with the abort signal, which collects stdout and stderr) and `heavy?: string`. The unit tests use a real temporary git repository (`git init`, one commit, a bare `origin`) and a runner that runs `git` for real and fakes `pnpm`, `node <heavy>`, and `npm`: the fake archive step writes a small file, and the fake install writes `node_modules/@thrashplay/wishem/package.json` and a `bin/wishem.js` that prints the usage of the launcher. Each test removes its temporary folders in `afterEach`, also on a failure.

Margin rule. Each wait on a child process has its own time limit, and each limit is less than the timeout of the test: a real `git` call 10 s (expected below 1 s), a run of `node scripts/trial-pin.ts` 20 s (expected below 3 s), a wait for a marker file 10 s; the timeout of each test is 60 s. `afterEach` sends SIGKILL to each child of the test that is still alive and waits for its exit (limit 5 s), then runs `git worktree remove --force` for each test worktree and removes the temporary folders, also on a failure.

## Interfaces

Package `@thrashplay/wishem-trial-game`, `src/trial-pin.ts`:

```ts
export interface CommandResult {
  code: number
  stdout: string
  stderr: string
}
export type Runner = (
  command: string,
  args: readonly string[],
  options: { cwd: string; signal?: AbortSignal; env?: NodeJS.ProcessEnv },
) => Promise<CommandResult>

export interface TrialPin {
  trial: string
  tag: string
  commit: string
  version: string
  archive: string
  sha256: string
  builtAt: string
  bin: string
}

export type TrialPinReason = 'usage' | 'exists' | 'commit' | 'tag' | 'build' | 'install'
export class TrialPinError extends Error {
  readonly reason: TrialPinReason
}

export interface PinOptions {
  trial: string
  out: string
  repo: string
  commit?: string
  heavy?: string
  run?: Runner
  signal?: AbortSignal
  hold?: string
  now?: () => Date
  log?: (line: string) => void
}
export const pinTrial: (options: PinOptions) => Promise<{ pin: TrialPin; pinSha256: string }>

export type PinCheck = { ok: true; pin: TrialPin; pinSha256: string } | { ok: false; faults: string[] }
export const checkPin: (folder: string, options: { repo: string; run?: Runner }) => Promise<PinCheck>
```

`TrialPinError` with reason `usage` gives exit code 2 in the CLI; each other reason gives exit code 1.

## Examples

```
$ pnpm --silent --filter @thrashplay/wishem-trial-game trial-pin pin asset-trial-1 --out /home/ana/trials/pin-1
trial-pin: build @thrashplay/wishem-core (1 of 31)
...
trial-pin: archive wishem-workbench-0.0.0-asset-trial-1.g7cabdaff9e1c.tgz
trial-pin: asset-trial-1 7cabdaff9e1c2d3b4a5f60718293a4b5c6d7e8f9 3f5a...e2c1
$ pnpm --silent --filter @thrashplay/wishem-trial-game trial-pin check /home/ana/trials/pin-1
trial-pin: ok asset-trial-1 7cabdaff9e1c2d3b4a5f60718293a4b5c6d7e8f9 3f5a...e2c1
$ pnpm --silent --filter @thrashplay/wishem-trial-game trial-pin check /home/ana/trials/pin-2
trial-pin: /home/ana/trials/pin-2/trial-pin.json does not exist
$ echo $?
1
```

## Failure Modes

| Failure                                    | Behavior                                                             | Recovery                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `git fetch` fails (no access)              | exit 1, `trial-pin: git fetch origin main failed`                    | Give `--commit`, or fix the access.                                          |
| A heavy call gets no slot 40 times, or 124 | exit 1 (D4), cleanup (D7)                                            | Run the pin again later.                                                     |
| `npm install` fails (network)              | exit 1, cleanup, no tag                                              | Run the pin again.                                                           |
| A signal during the pin                    | child killed, cleanup, exit 130 or 143                               | Run the pin again.                                                           |
| Two pins of one trial at one time          | The second tag creation fails (`git tag` exit 128) → exit 1, cleanup | Use one pin; the folder rule also refuses a second folder that is not empty. |

The pin is idempotent for the tag (a tag on the same commit is kept). It is not idempotent for the folder: a second pin needs an empty or new folder.

## Package Impact

| Package                         | Published or private | Bump  | Why                                  |
| ------------------------------- | -------------------- | ----- | ------------------------------------ |
| `@thrashplay/wishem-trial-game` | private              | minor | New script `trial-pin`, new exports. |

## The test guide

From the root of a worktree at the commit of the change, with `T=$(mktemp -d)`:

1. `pnpm --silent --filter @thrashplay/wishem-trial-game trial-pin pin gate-check-<n> --out $T/pin` → exit 0, last line `trial-pin: gate-check-<n> <40 hex> <64 hex>`. (About 15 to 40 minutes; it uses the heavy slots and the network.)
2. `pnpm --silent --filter @thrashplay/wishem-trial-game trial-pin check $T/pin` → exit 0, `trial-pin: ok ...` with the same values.
3. `pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy $T/copy`, then `$T/pin/node_modules/.bin/wishem actions $T/copy` → exit 1 with `has no session log` (the subcommand exists).
4. Append one byte to `$T/pin/<archive>`. Run step 2 again → exit 1 with `has sha256`.
5. `git worktree list` has no `trial-pin-` entry, and `.claude/worktrees/` of the main checkout has no `trial-pin-` folder. Clean up: `git tag -d wishem/trial/gate-check-<n>` and remove `$T`.

## Risks / Trade-offs

- [A full build of `@thrashplay/wishem...` in a fresh tree takes many heavy calls] → One package for each call keeps each call below 140 seconds. The turbo cache of the build tree is empty, so a pin takes about 15 to 40 minutes.
- [The install needs the pnpm store of the repository] → The build worktree is in `.claude/worktrees/` of the main checkout, on the file system of the repository store; the pin stops when the two store paths differ.
- [The tag is local until the lead pushes it] → The guide says to push it, and `check` reads the local tag.
