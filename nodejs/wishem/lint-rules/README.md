# @thrashplay/wishem-lint-rules

The ESLint rules of Wishem. Each rule finds a fault that the reviews found again and again, so that `pnpm lint` finds the fault before a review.

## The rules

| Rule                           | Runs on                                           | Reports                                                                                                                           |
| ------------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `wishem/multiline-doc-comment` | Each source file, but no `*.gen.ts` file          | A doc comment that starts and ends on one line. A doc comment with only a tag (`/** @type {…} */`) is permitted.                  |
| `wishem/one-line-comment`      | The same files, but no config file of `pnpm sync` | An inline comment of more than one line: `//` comments on adjacent lines, or a block comment that is not a doc comment.           |
| `wishem/no-fixed-wait`         | `*.test.*`, `*.spec.*`, and each file in `tests/` | A wait of a fixed time: `waitForTimeout`, a promise that only `setTimeout` resolves, and the timers of `node:timers/promises`.    |
| `wishem/limits-fit-timeout`    | The same test files                               | A time limit of a wait that is not less than the timeout of its test, and a test whose time limits add up to its timeout or more. |

`wishem/multiline-doc-comment` has a fix. `pnpm lint:fix` in a package writes each doc comment of `src/` on three lines.

`wishem/one-line-comment` does not count a directive comment (for example `// eslint-disable-next-line` or `// @vitest-environment node`) or a `///` comment.

`wishem/no-fixed-wait` permits a delay of `0`, which gives one turn to the event loop. It permits a promise in the list of `Promise.race`, because that promise is a time limit. It permits a timer that rejects, and a timer that does more than resolve.

```ts
// Reported.
await new Promise((resolve) => setTimeout(resolve, 50))
await page.waitForTimeout(100)

// Permitted: the test waits for the event, and the wait has a time limit.
await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, EXIT_LIMIT_MS, 'late'))])
```

`wishem/limits-fit-timeout` checks a test or a hook only when the file gives its timeout: an argument of the test, `test.setTimeout`, `vi.setConfig({ testTimeout })`, or the options of a `describe` around the test. A time limit of a wait is an argument of a call in the test: a constant whose name ends with `MS`, `TIMEOUT`, `LIMIT`, or `WAIT`, a property `timeout`, or the argument of `AbortSignal.timeout`. The rule does not see a wait in a helper function, so a test with no report can still break the margin rule of `docs/flow/briefs-and-reviews.md`. When two waits run at the same time, or only one of them runs, the sum of the rule is too high: use `// eslint-disable-next-line wishem/limits-fit-timeout -- <reason>`.

```ts
const WAIT_MS = 5000

// Reported: three waits of 5 s add up to the timeout of 15 s.
it('releases each held response', async () => {
  await within(first, WAIT_MS)
  await within(second, WAIT_MS)
  await within(third, WAIT_MS)
}, 15_000)
```

## How a package turns the rules on

Each package of `nodejs/wishem/` has this package in `devDependencies` and has the file `eslint.config.d/20-wishem-rules.js`:

```js
export { default } from '@thrashplay/wishem-lint-rules'
```

Give a new package the two parts. `exports` of this package names the source file `src/index.ts`, and Node.js loads it with no build. Thus `src/index.ts` imports no other file of the package and uses only TypeScript syntax that Node.js can remove.

## The faults that were in the code before a rule

A file `eslint-suppressions.json` in a package holds, for each file, the number of faults of `wishem/one-line-comment`, `wishem/no-fixed-wait`, and `wishem/limits-fit-timeout` that the file had when the rule started. ESLint does not report these faults.

- When a file gets one more fault than its number, ESLint reports each fault of that rule in the file. Correct the new fault.
- When a file has fewer faults than its number, ESLint stops with "There are suppressions left that do not occur anymore". Run this command in the folder of the package, in a heavy slot, and commit the file:

  ```
  pnpm exec eslint --prune-suppressions .
  ```

- Do not add a number to the file for new code. When a fixed wait is necessary, use `// eslint-disable-next-line wishem/no-fixed-wait -- <reason>`.

## Exports

- The default export: the flat-config fragment that turns the rules on.
- `plugin`: the ESLint plugin with the four rules.
