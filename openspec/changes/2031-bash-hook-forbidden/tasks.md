# Tasks

The implementer writes the tests first and shows the failing run in the report. All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). No test reads the real state folder or calls GitHub. Write docs and comments in ASD-STE100. Run Prettier on the changed files. Report each finding outside the task and do not correct it. Do not edit the state folder (`/workspace/.agent/wishem/`).

## Task 1: The shell-word module

Read: design.md "Context", D1, "Interfaces", "Tests and fixtures"; spec `wishem/flow/bash-hook` "The hook finds a command in each part of a command line"

Files: `shell-words.mjs`, `shell-words.test.mjs`
Interfaces: produces `base(word)`, `split(text)`, `strip(words)`.

- [ ] 1.1 Write `shell-words.test.mjs` with the cases of design.md "Tests and fixtures" for `shell-words.test.mjs`, and show the failing run.
- [ ] 1.2 Add `shell-words.mjs` (D1). Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test --test-timeout=30000 nodejs/wishem/docs/flow-scripts/shell-words.test.mjs`.

## Task 2: The rules of the hook

Read: design.md "Context", D2, "Interfaces", "Tests and fixtures"; spec `wishem/flow/bash-hook` "The hook refuses the forbidden GitHub commands", "The hook refuses a heavy command that does not run through heavy.mjs", "The hook refuses a download of Node.js and another Node.js", "The hook refuses pkill and killall", "The hook finds a command in each part of a command line"

Files: `bash-hook.mjs`, `bash-hook.test.mjs`
Interfaces: consumes `base`, `split`, `strip` of Task 1; produces `verdict(text)`.

- [ ] 2.1 Write the `verdict` tables of design.md "Tests and fixtures" in `bash-hook.test.mjs` (refused with the rule, permitted, and the four reason texts), and show the failing run.
- [ ] 2.2 Add `verdict` to `bash-hook.mjs` (D2): the walk, the `heavy.mjs` unwrap, and the four rules in order. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test --test-timeout=30000 nodejs/wishem/docs/flow-scripts/bash-hook.test.mjs`.

## Task 3: The hook process and its docs

Read: design.md "Context", D3, "Interfaces", "Examples", "Failure Modes", "Migration Plan", "The test guide", "Tests and fixtures"; spec `wishem/flow/bash-hook` "The hook applies only to a subagent", "Each refusal adds one fault row and a crash permits the command"

Files: `bash-hook.mjs`, `bash-hook.test.mjs`, `hook-faults.mjs` (JSDoc only), `nodejs/wishem/docs/flow/scripts.md`, `nodejs/wishem/docs/flow/briefs-and-reviews.md`, `nodejs/wishem/docs/flow/starting-the-lead.md`
Interfaces: consumes `verdict` of Task 2 and `appendFault` of `hook-faults.mjs`; produces `hook(input, { state })` and the script.

- [ ] 3.1 Add the process tests of design.md "Tests and fixtures" to `bash-hook.test.mjs`, and show the failing run.
- [ ] 3.2 Add `hook` and the main block to `bash-hook.mjs` (D3), with a header comment of at most 3 lines. Add `'bash-hook'` to the JSDoc type of `hook` and to the header comment (line 1) of `hook-faults.mjs`. Verify with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node --test --test-timeout=30000 nodejs/wishem/docs/flow-scripts/bash-hook.test.mjs nodejs/wishem/docs/flow-scripts/shell-words.test.mjs nodejs/wishem/docs/flow-scripts/hook-faults.test.mjs`, then the 5 repeat runs of design.md "Margins and repeat runs".
- [ ] 3.3 In `scripts.md` "The scripts", add one item for `bash-hook.mjs` and one for `shell-words.mjs`; in the item of `hook-faults.mjs`, add `bash-hook` to the hooks (the sentence "`hook` is `flow-hook` or `lead-slot-hook`" also names `bash-hook`). In `briefs-and-reviews.md`, add the section "The Bash hook" after "The dispatch hook": the commands that it refuses (with the rule of each), the scope (subagents only), the `heavy.mjs` unwrap, the switch `control/hook-off`, the fault row, and the crash rule. In `starting-the-lead.md` step 2, add the `PreToolUse` entry with the matcher `Bash` and the command `node <state>/flow-main/nodejs/wishem/docs/flow-scripts/bash-hook.mjs` (timeout 10), and one sentence for it after the block.
- [ ] 3.4 Run the steps of design.md "The test guide", and put each result in the report.
- [ ] 3.5 Add no changeset: the empty changeset `.changeset/2031-00-plan.md` of the plan commit covers the change (no package). Verify with `git status --short`.
- [ ] 3.6 Write in the body of the pull request that this change closes item 2 of #2078 ("The Bash hook of a subagent refuses `pkill -f`").
