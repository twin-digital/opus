# Design

## Context

- Change #2059 (`openspec/changes/2059-trial-pin`) adds `src/trial-pin.ts` to `@thrashplay/wishem-trial-game`: `checkPin(folder, { repo, run? })` returns `{ ok: true, pin, pinSha256 }` or `{ ok: false, faults }`. Each fault is one line that starts with `trial-pin: `. The check reads the tag `wishem/trial/<trial>` in `repo`. The test-only file `src/trial-pin.fixture.ts` exports `createPinFixture(trial?)`: a temporary repository with the tag, and a pin folder that agrees with it.
- `trial-pin check <folder>` prints `trial-pin: ok <trial> <commit> <sha256 of trial-pin.json>`.
- The art judge CLI (`art-judge/src/cli.ts`) has `runSet` for `measure` and `judge`. `buildResult` (`src/result.ts`) makes `JudgeResult`, with a fixed key order and no time and no absolute path. `InputError` gives exit code 1, `UsageError` exit code 2. The CLI tests run the built bin `bin/wishem-art-judge.js`.
- The vitest config resolves the `source` export condition, so a test of `art-judge` can import `src/` of `trial-game`. The built bin imports `dist/` of `trial-game`; turbo builds `trial-game` first (`^build`).

## Goals / Non-Goals

**Goals:**

- Each art judge result of a set with a pin names the commit and the sha256 of `trial-pin.json`.
- A pin that does not agree stops the judge before any model run and any write.

**Non-Goals:**

- No change to `compare`, `anchors`, or `health`. They ignore `--pin`, as they ignore the other options that they do not use.
- No change to the judge version, `checkPin`, or `trial-pin.json`.

## Decisions

### D1 The pin module of the art judge

New file `art-judge/src/pin.ts` with `readPin` and `PinError` (see "Interfaces"). `readPin(folder, { cwd, run })`:

1. Resolves `folder` against `cwd` (default `process.cwd()`).
2. Finds the repository: `git rev-parse --show-toplevel` in `cwd` (`execFile`, no shell, limit 10 s). A fault gives `PinError` with the one line `wishem-art-judge: --pin needs a git repository at <cwd>`.
3. Calls `checkPin(<absolute folder>, { repo, run })`. `run` goes only to `checkPin`.
4. `{ ok: false, faults }` gives `PinError` with the faults, in their order.
5. `{ ok: true, pin, pinSha256 }` gives `{ trial: pin.trial, tag: pin.tag, commit: pin.commit, sha256: pinSha256 }`.

`readPin` finds the repository from the current folder. Run the judge from the root of the same repository as `trial-pin check`, or the two can read different tags.

`index.ts` exports `readPin`, `PinError`, and `ResultPin`. `package.json` gets `"@thrashplay/wishem-trial-game": "workspace:*"` in `dependencies`. Import from `@thrashplay/wishem-trial-game/trial-pin` (the `./*` export), so the judge does not load `project.ts`.

Alternative: read `trial-pin.json` in the art judge with its own checks. Rejected: the issue requires the checks of `checkPin`, and two copies of the checks can differ.

### D2 The option `--pin` and the order of the checks

`parse` gets `pin: { type: 'string' }`. In `runSet`, after the usage checks and the parse of `--samples` and `--seed`, and before `readManifest`: when `--pin` is a string, `await readPin(values.pin)`. A `--pin` with no value is a usage error of `parseArgs` (exit 2). The CLI catches `PinError`: it writes each line of `faults` on stderr, then `wishem-art-judge: the pin <folder> does not agree, so no result is written`, and sets exit code 1. Because the check is first, a refused pin starts no model run and writes no file.

### D3 The key `pin` of the result

`JudgeResult` gets `pin: ResultPin | null`, after `input` in the key order. `buildResult` takes `pin?: ResultPin | null` (default `null`). The fields hold no absolute path, so the rule "no time and no absolute path" stays true. The judge version does not use the pin.

### D4 The output line

With a pin, the CLI prints `pin <trial> <commit> <sha256>` between the summary line and the `wrote` line. The order of the values is the order of the `trial-pin check` line. With no pin, the output does not change.

### D5 The run report template

`trial-game/README.md` gets the section "The run report" after "Start a trial run". It has a fenced Markdown template:

```markdown
# Run report: <trial>, run <n>

- Trial: <trial>
- Tag: wishem/trial/<trial>
- Commit: <commit>
- sha256 of trial-pin.json: <sha256>
- Designer: <name>
- Date: <yyyy-mm-dd>
- Art judge result: <path of result.json>
```

The text says: run `pnpm --silent --filter @thrashplay/wishem-trial-game trial-pin check <pin>` from the root of the repository (absolute `<pin>`); the line `trial-pin: ok <trial> <commit> <sha256>` gives the values of Trial, Commit, and sha256; the tag is `wishem/trial/<trial>`; the key `pin` of the art judge result has the same commit and sha256 when the judge ran with `--pin <pin>`.

## Interfaces

Package `@thrashplay/wishem-art-judge`, `src/pin.ts`:

```ts
import type { Runner } from '@thrashplay/wishem-trial-game/trial-pin'

export interface ResultPin {
  trial: string
  tag: string
  /** The commit SHA of the pin (40 hex). */
  commit: string
  /** The sha256 of trial-pin.json (64 hex). */
  sha256: string
}

export class PinError extends Error {
  readonly faults: string[]
}

export const readPin: (folder: string, options?: { cwd?: string; run?: Runner }) => Promise<ResultPin>
```

`src/result.ts`: `JudgeResult` gets `pin: ResultPin | null`; `buildResult` gets the optional argument `pin`.

```mermaid
classDiagram
  class JudgeResult {
    judgeVersion
    input
    pin
    totals
  }
  class ResultPin {
    trial
    tag
    commit
    sha256
  }
  JudgeResult --> "0..1" ResultPin : pin
```

`JudgeResult.pin` and `ResultPin` are new. The other fields do not change.

```mermaid
sequenceDiagram
  participant CLI as wishem-art-judge
  participant P as readPin
  participant C as checkPin (trial-game)
  CLI->>P: --pin folder
  P->>P: git rev-parse --show-toplevel
  P->>C: checkPin(folder, repo)
  C-->>P: ok, pin, pinSha256
  P-->>CLI: ResultPin
  CLI->>CLI: read set, measure, write result.json with pin
  C-->>P: faults (error path)
  P-->>CLI: PinError, exit 1, no files
```

## Examples

```
$ node nodejs/wishem/art-judge/bin/wishem-art-judge.js measure --set /home/ana/trials/run-1/product/model/assets --manifest /home/ana/trials/run-1/asset-slots.json --brief nodejs/wishem/art-judge/fixtures/brief.json --pin /home/ana/trials/pin-1 --out /home/ana/trials/run-1-judge
floors fail (palette: 10 slots) · H 69.04 · judge h2-85a7984bfbdc
pin asset-trial-1 7cabdaff9e1c2d3b4a5f60718293a4b5c6d7e8f9 9e75367aa4c375345a5ed876150adb302dc8a2a11038355ddbfe29aa7e0b86e5
wrote /home/ana/trials/run-1-judge/result.json and /home/ana/trials/run-1-judge/sheet.png
$ node nodejs/wishem/art-judge/bin/wishem-art-judge.js measure ... --pin /home/ana/trials/pin-2 --out /home/ana/trials/run-2-judge
trial-pin: /home/ana/trials/pin-2/trial-pin.json does not exist
wishem-art-judge: the pin /home/ana/trials/pin-2 does not agree, so no result is written
$ echo $?
1
```

The part of `result.json`:

```json
"pin": {
  "trial": "asset-trial-1",
  "tag": "wishem/trial/asset-trial-1",
  "commit": "7cabdaff9e1c2d3b4a5f60718293a4b5c6d7e8f9",
  "sha256": "9e75367aa4c375345a5ed876150adb302dc8a2a11038355ddbfe29aa7e0b86e5"
},
```

## Failure Modes

| Failure                                      | Behavior                                        | Recovery                                       |
| -------------------------------------------- | ----------------------------------------------- | ---------------------------------------------- |
| The current folder is not in a repository    | exit 1, the line of D1 step 2, no files         | Run the judge from the root of the repository. |
| The tag is not local (another clone)         | exit 1, `trial-pin: tag <tag> does not exist`   | `git fetch origin --tags`, then run again.     |
| The pin changed after the pin step           | exit 1, the fault lines of `checkPin`, no files | Use the right pin folder, or pin again.        |
| `checkPin` runs `git` or `node` and it hangs | The limits of the runner of #2059 end the child | Run again.                                     |

The judge reads the pin and writes nothing for it, so a run with a pin is idempotent in the same way as a run with no pin.

## Package Impact

| Package                         | Published or private | Bump  | Why                                                   |
| ------------------------------- | -------------------- | ----- | ----------------------------------------------------- |
| `@thrashplay/wishem-art-judge`  | private              | minor | New option `--pin`, new key `pin`, new exports.       |
| `@thrashplay/wishem-trial-game` | private              | patch | The guide gets the run report template (README only). |

## The test guide

From the root of a worktree at the commit of the change, after `pnpm --filter @thrashplay/wishem-art-judge build`:

1. Make a fake pin with the fixture of #2059. The command prints the repository and the pin folder:
   `pnpm --silent --filter @thrashplay/wishem-trial-game exec node --conditions=source --input-type=module -e "const f = await import('./src/trial-pin.fixture.ts'); const p = await f.createPinFixture('gate-check'); console.log(p.repo, p.folder)"`
2. Make a copy: `pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy <copy>`. In the printed repository, run `node <root>/nodejs/wishem/art-judge/bin/wishem-art-judge.js measure --set <copy>/product/model/assets --manifest <copy>/asset-slots.json --brief <root>/nodejs/wishem/art-judge/fixtures/brief.json --pin <folder> --out <out>`, with absolute paths → exit 0, the line `pin gate-check <40 hex> <64 hex>`, and `pin` of `result.json` has the same commit and sha256.
3. Append one byte to the archive in the pin folder. Run step 2 again with a new `--out` → exit 1, a line with `has sha256`, and no `result.json` in that folder.
4. Run step 2 from `/tmp` (not a repository) → exit 1 with `needs a git repository`.
5. Read the section "The run report" of `trial-game/README.md`. Verify the four pin fields and the copy rule.
6. Remove the parent folder of the printed repository.

## Risks / Trade-offs

- [The judge needs the local tag] → The guide says to run `git fetch origin --tags` on another clone, as the guide of the pin says.
- [A new edge between two packages of the same layer (6)] → The render script orders the packages of one layer by rank. When `render.mjs` fails on the new arrow, the task reports it and stops.
