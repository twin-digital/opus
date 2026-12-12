# Ledger of 2101-lead-handover

- T1 done: drain-lib.mjs, drain start and drain cancel. Review and re-review clean after one fix.
- T2 done: handover mail (outgoing sender, handover kind). Review clean.
- T3 done: current sessions, drain status, drain end. Review clean.
- T8 done: sheet lock. One Important (evidence only) fixed, no code change, no re-review. Next: Tasks 4, 5, 6, 7, then 9. Task 7 must run the 5-run check of drain-guard.test.mjs with sheet.test.mjs (8.1).
- T4 done: dispatch rules of a drain in flow-hook.mjs. Review clean. Task 6 must switch the card path in flow-hook.mjs to DRAIN_CARD_FILE.
- T5 done: counts of the outgoing lead in dispatchCheck. Review clean.
- T6 done: drain card, Stop hook, resume text. Review clean.
- T7 done: drain-guard.mjs. One Important fixed, re-review clean. 5 runs of drain-guard and sheet tests all pass. Next: Task 9.
- T9 done: flow documents. One Important fixed (text only). T8 re-review clean. Plan fault: design.md test guide step 1 needs a full limits.json (caps, stops, pace).
- Flow review of PR 2111: I-1 fixed (`done` also from `emptySince`, set by `drain status`), I-2 fixed (hooks keep refusing the outgoing session of drain-done while its process lives), I-3 fixed (test sets WISHEM_PROJECTS_DIR). M-1 to M-6 left (logged).
- Final review: I-1 fixed (spec and design name `emptySince`, `markEmpty`, `endedSession`), I-2 fixed (the guard refuses the ended outgoing session while its process runs; the drain card has a step for `no drain`). Minor FR-M1 and FR-M2 are in the Minor log only.

## Final review report

```text
Final review of PR #2111 (issue #2101, change 2101-lead-handover, branch 2101-apply, HEAD 7a2a1be15), 2026-12-12.
Reviewer: final-review (opus). Read only. No file of the repository changed.

Summary: Critical 0, Important 2, Minor 2.

Checks done
- review-gate.mjs 2101-lead-handover --receipt .../7a2a1be1-63e736cbd180.json: GATE pass (guide: 6 steps, 0 changed).
- check-change verify --need build,typecheck,lint,test,ui: "RECEIPT valid: 1 parts, 0 packages, kinds scripts, base 4b616775, replayed 0" and "NARROWED by --need ...". Plain verify: RECEIPT valid. No package changed (flow-scripts/ and flow/ are in no package), so no dependent package and no test:ui selection. Step 8: OK.
- Own run (heavy.mjs node --test) of drain-lib, drain-status, drain-guard, control, capacity, claim-check, mail, sheet, lead-slot-hook, flow-hook tests at HEAD: 259 pass, 0 fail.
- Real state: before and after the run, ~/.claude/projects/-workspace-opus had 84 files and no S1.jsonl; no file under ~/.claude changed (find -newer); /workspace/.agent/wishem/control has no drain.json, lead-pids.json or drain-done; no "session s1"/"drain started" text in the real control folder, lead.md or work events. The other changed files of the state folder are from the live lead. I-3 fix is real.
- Failing-first (scratch copy, the 5 code files and drain-card.md at 6632bdd4a, the tests of HEAD): the new tests fail on the old code: "outgoing session reaches done ... by the second status", "endedSession ...", "state: done with a fresh transcript when emptySince is older than 20 minutes", 2 markEmpty tests, "drain rule 2: ... session of drain-done ...", "drain: after drain end the stop of the outgoing session passes". (3 "check ..." tests of control.test fail only because the copy is outside the repository; they fail the same at HEAD in the copy.)
- Break checks on the fix code (scratch copy), each made a test fail: endedSession without processMatches (2 fail); flow-hook ended rule without the agent_id check (1); markEmpty never clears emptySince (2); endedSession takes the oldest drain-done file (1); drain status without markEmpty (1).
- Test guide: 0 steps changed; I ran steps 1-6 in a scratch state folder because markEmpty changes the status path. Each result is as the guide says (exit 1 no live process record; started; exit 1; active; done; dead; active; deny; no output exit 0; exit 1 names Result:; no such file).
- Architecture: the change adds no runtime unit of the product (flow scripts of the lead only). render.mjs --check: "render: each file is current".
- Delta spec: only ADDED requirements of the new capability wishem/flow/lead-handover; main has no such spec. No MODIFIED requirement to copy.
- Open Bug issues of app:wishem (12): none touches flow-hook, lead-slot-hook, control, mail, sheet, claim-check or capacity (#2117 is ui-sweep.mjs). design.md "Open Bug issues" is still true.
- Changeset: one empty changeset (.changeset/2101-01-lead-handover.md) for a change with no package. OK by ~/.claude/rules/changesets.md.
- Margin rule: the fix adds no test with real processes or a browser (the sheet lock test was checked by the flow review: hold point, 10 s child limit < 30 s test limit, kill in finally).
- CI: on f7f8e81b5 the run 48927296320 was cancelled by the push of 7a2a1be15 (lint-build-test and the 3 ui-part jobs "cancelled"); ui-tests is the summary job and fails when its parts are cancelled. The cause is not this change. On 7a2a1be15 (run 48927380186) each job passed, ui-tests included.

Important

I-1 openspec/changes/2101-lead-handover/specs/wishem/flow/lead-handover/spec.md:35 and :49 (with design.md:40, :62, :90, :133-139, Interfaces)
Claim: the fix f7f8e81b5 changed the behavior (emptySince for done; the hooks keep rules for the ended session), but the delta spec and design.md still give the old behavior, so the archive puts wrong text into the main spec.
Evidence: spec :35 says done is "no new transcript line for 20 minutes" only; drain-status.mjs:74-78 also uses emptySince. Spec :49 says "with no drain file, each hook SHALL act as with no drain"; flow-hook.mjs:289-296 and lead-slot-hook.mjs:154 act differently for the session of the newest drain-done file. design.md has no emptySince, markEmpty or endedSession.
Correction text:
- spec :35, replace the done part with: "`done` (no live agent, no land run, and no new transcript line for 20 minutes or an `emptySince` older than 20 minutes; `drain status` sets `emptySince` at the first status with no agent and no land run and clears it at the first status with one)".
- Add the scenario under "The state of a drain":
  "#### Scenario: The outgoing lead runs the status itself
  - **WHEN** the outgoing session has no live agent and no land run, its transcript is new, and two `drain status` runs are more than 20 minutes apart
  - **THEN** the second `drain status` prints `done`"
- spec :49, replace with: "The hooks SHALL apply the rules of a drain only in the states `active` and `past-limit`. In the states `done` and `dead`, and with no drain file, each hook SHALL act as with no drain, except for the session of the newest file of `control/drain-done/` while its recorded process runs: the dispatch hook SHALL refuse an Agent call of its main thread, and its Stop hook SHALL give no dispatch prompt."
  and add the scenario "#### Scenario: The outgoing session after drain end / - **WHEN** `drain end` moved the drain file and the process of the outgoing session runs / - **THEN** an Agent call of its main thread is refused, and its stop gives no dispatch prompt".
- design.md D1: add `emptySince?` to the drain file fields. D3: "`done` when no claim, no land run, and the transcript `mtime` or `emptySince` is more than 20 minutes old; `markEmpty(status)` (called by `drain status`) sets and clears `emptySince`". D5: add rule "5. No drain file and `endedSession()` is the session with no `agent_id`: refuse as rule 2." D7: "After `drain end`, a stop of `endedSession()` passes." Interfaces: add `endedSession = ({ proc } = {}) => string | undefined` (drain-lib.mjs) and `markEmpty = (status, now) => undefined` (drain-status.mjs). State diagram: "active --> done: no claim, no land run, 20 min idle or empty".

I-2 nodejs/wishem/docs/flow-scripts/drain-guard.mjs:61 and drain-card.md:18-21
Claim: the I-2 fix is partial: after `drain end`, while the outgoing process lives, the guard permits land.mjs, a mail read or ack as lead and sheet writes, and the drain card has no step for the cron output `no drain`.
Evidence: probe in a scratch state folder (drain-done/2026-12-12T00:00:00Z.json of session s1, a lead-pids record that matches a live process): endedSession() gives "s1", `drain status` prints "no drain", and drain-guard.mjs gives no output and exit 0 for {"session_id":"s1","command":"node land.mjs 2111 --issue 2101"} and for "node mail.mjs read --as lead". "The steps of the new lead" step 5 permits `drain end` at the state `done`, which the new lead can see before the next 30-minute cron of the outgoing lead. That cron then prints `no drain`, and the card gives no step for it. The one-writer rule of issue section 4 then depends only on the memory of the outgoing lead.
Correction text:
- drain-guard.mjs hook: "export const hook = (input, status = drainStatus(), ended = status ? undefined : endedSession({ proc: process.env.WISHEM_PROC_DIR ?? '/proc' })) => { const session = input?.session_id; const live = applies(status) && session === status.drain.session; if (!live && (ended === undefined || session !== ended)) return null; ..." (import endedSession from ./drain-lib.mjs), with a test "drain-guard: after drain end the outgoing session with a live process is still refused" and one for a dead process (permitted).
- drain-card.md, after the `STOP NOW` line, add: "   - `no drain` (the new lead ended the drain): send `Result: drain done` (one `handover` mail) if you did not send it, send one notice to the concierge, delete the cron, end the turn."
- lead-handover.md, the terms paragraph: "After `drain end`, the hooks keep the rules for the main thread of the outgoing session while its process lives: its Stop hook gives no dispatch prompt, `flow-hook` refuses its `Agent` calls, and the guard refuses its writes." Spec I-1 text above then names the guard too.

Minor (each logged with minor-log.mjs)

FR-M1 nodejs/wishem/docs/flow-scripts/drain-status.mjs:91 - markEmpty writes {...status.drain, emptySince} from the drain read at the start of drainStatus; a write of `stop` (drain end --now) or `cardGiven` between the read and the write is lost. Correction: write {...readDrain(), emptySince: ...} and, for the clear, take rest from readDrain().
FR-M2 nodejs/wishem/docs/flow-scripts/control.test.mjs:403 - "drain status: a live agent clears emptySince" passes on the code before the fix (emptySince is never set there). Correction: after the first drain('status'), add assert.ok(JSON.parse(readFileSync(drainFile(dir), 'utf8')).emptySince).

Already known, not repeated: flow review M-1 to M-6 and triage.md deferred Minor findings.

Outside scope, noted only
- The post-merge steps (resume-hook.mjs and agents-lib.mjs edits, flow-main refresh, the settings entry of the owner, the live trial) are outside the repository (design Migration Plan).

What the finisher must do
1. Fix I-1 (spec and design text) and I-2 (guard and card), with failing-first tests for I-2; run the flow-script tests through heavy.mjs; get a new receipt.
2. Archive the change: pnpm exec openspec archive 2101-lead-handover (new main spec openspec/specs/wishem/flow/lead-handover/spec.md); check that the main spec has the I-1 text.
3. PR #2111 body with "Closes #2101", the post-merge steps of design.md "Migration Plan", and the owner settings entry step; mark the PR ready.
```
