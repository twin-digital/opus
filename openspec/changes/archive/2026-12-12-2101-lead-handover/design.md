# Design

## Context

See proposal.md "Why" and issue #2101 (sections 1 to 8, owner decisions of 2026-12-12 01:24). All files are in `nodejs/wishem/docs/flow-scripts/` unless the path says otherwise. The hooks of the lead run from `<state>/flow-main`, an extract of `flow-scripts/` and `flow/agents/` of `origin/main` (`flow/starting-the-lead.md`). A file of `flow/` other than `flow/agents/` is not in that extract.

- Each hook input has `session_id`. A hook call of a subagent has the session of its lead and an `agent_id`. The session ID stays the same after a compact (measured, issue #2101).
- The work events (`work-events.mjs`) hold each dispatch with `session`, `slot`, and `parent`. `work-fold.mjs` gives the open agents (claims, each with `session`) and `leadSession`, the session of the last dispatch with `parent: null`.
- `capacity.mjs`: `capacity(limits, claims)` counts claims by slot kind. `liveClaims(claims, { current })` drops the claims that `claimVerdict` (`claim-check.mjs`) releases. Rule 3 of `claimVerdict` releases a claim of a session that is not `current` (`other session`). `currentSession()` is `leadSession`. `reconcile.mjs` and the shadow step of `dispatch-check.mjs` use these.
- `flow-hook.mjs` runs the dispatch check with the counts of the `Check:` line. `ListAgents` shows the agents of one session only, so the counts of the new lead do not have the agents of the outgoing lead.
- `lead-slot-hook.mjs` (Stop) loads `<state>/tools/agents-lib.mjs` at run time.
- `<state>/resume-hook.mjs` (SessionStart) copies some flow scripts from `origin/main` to `<state>/main/` and adds the text of `lead-resume-extra.mjs`.
- `sheet.mjs` reads the sheet, changes it, and writes it with `writeFileSync`. `dispatch-check.mjs` and `after-merge.mjs` call it.
- In the process tree, a hook runs under a shell or directly under the `claude` process. `/proc/<pid>/stat` has the name in field 2 (in parentheses), the parent in field 4, and the start time in field 22. The name of the Claude Code process is `claude`.

Plan size (rule 3 of "The size of a plan"): one change. Each extra change costs about 14 units. The mail kind `handover` (Task 2) and the sheet lock (Task 8) are necessary for the drain outcome. Owner decision 6 puts the guard (Task 7) in the first slice.

## Goals / Non-Goals

**Goals:**

- One drain file is the one source. Each rule is code in the repository. The state folder gets only small calls (see "Migration Plan").
- Each hook is safe on a fault: `drain-guard.mjs` permits; `flow-hook.mjs` keeps its fault rules.

**Non-Goals:**

- No signal to the outgoing process (owner decision 2).
- No change of `agents-lib.mjs` or `resume-hook.mjs` in this change. The lead edits them after the merge.

## Decisions

### D1: The drain file and the commands

`control/drain.json`: `{ session, since, until, by, cardGiven?, stop?, emptySince? }` (ISO times). `drain-lib.mjs` reads and writes it with `writeAtomic` of `control-lib.mjs`.

`control.mjs drain <sub>` (`--by <owner|concierge|lead>` is necessary for `start`, `end`, and `cancel`; each records the change with `lib.commit`):

- `start [--hours <n>] [--session <id>]`: the session is `--session`, else `leadSession` of `work-fold.mjs`. Refuse when the file exists (name its session), when no session is known, when `<projects>/-workspace-opus/<session>.jsonl` does not exist (`WISHEM_PROJECTS_DIR` as in `claim-check.mjs`), and when `processMatches(proc, readLeadPids()[session])` is false. The last refusal prints `control.mjs: session <id> has no live process record: make one dispatch after the flow-main refresh`. `until` = now + n hours (default 4, an integer from 1 to 24).
- `status`: D3.
- `end`: refuse when the state is `active` or `past-limit` and the session has a live agent or a land run (print them; give `--now`). Else move the file to `control/drain-done/<since>.json`.
- `end --now`: set `stop` to now. `drain status` then prints the line `STOP NOW`. The outgoing lead stops each agent and sends one `handover` mail with `Result: stopped` for each. Later, `drain end` ends the drain.
- `cancel`: remove the file.

`start` prints `drain started: session <id> until <until>`. `cancel` prints `drain cancelled: session <id>`.

### D2: The process record

`flow-hook.mjs`, at each `PreToolUse` Agent call with no `agent_id` and a `session_id`, calls `recordLeadPid(session)` before `decide`. It never changes the answer: a fault goes to `control/hook-errors.log`.

- `claudeProcess(proc, start)`: from `start` (the `process.ppid` of the hook), go up the parent chain of `<proc>/<pid>/stat` for at most 10 steps, to the first process with the name `claude`. Return `{ pid, started }` (`started` is field 22), or `null`. Read the fields after the last `)`.
- `control/lead-pids.json`: `{ "<session>": { pid, started, at } }`, written with `writeAtomic`. Keep the 20 newest sessions. Do not overwrite the record of the drain session.
- `processMatches(proc, record)`: true when `<proc>/<pid>/stat` exists and its field 22 is `record.started`.

This record replaces the process ID record in `resume-hook.mjs` of issue section 7 (ruling R3).

### D3: The state and the ownership

`drain-status.mjs` (it imports `capacity.mjs`, `claim-check.mjs`, `work-fold.mjs`, and `drain-lib.mjs`):

- `outgoingClaims(drain)`: `liveClaims(openClaims(), { current: [drain.session, currentSession()] })` with `claim.session === drain.session`.
- `landRuns(proc, rootPid)`: the issues of each `land.mjs <pr> --issue <n>` process (`/proc/<pid>/cmdline`) whose parent chain has `rootPid`.
- `drainStatus({ now, proc })`: `null` with no file. Else `{ drain, state, claims, lands }`. State: `dead` when no record or `processMatches` is false; `done` when no claim, no land run, and the transcript `mtime` or `emptySince` is more than 20 minutes old (`markEmpty(status, now)`, called by `drain status`, sets `emptySince` at the first status with no claim and no land run, and clears it at the first status with one); `past-limit` when now is after `until`; else `active`.
- `applies(status)`: the state is `active` or `past-limit`.
- `ownedIssues(status)`: the issues of the claims and the land runs, when `applies`. Else none.
- `outgoingCounts(status, limits)`: `capacity(limits, claims)` held counts `{ implementation, fable, total }`, when `applies`. Else zeros.

`drain status` prints `DRAIN <state> session <id> since <t> until <t>`, then one line `agent <role> <id> #<issue> <slot>` for each claim, one line `land #<issue>` for each land run, `STOP NOW` when `stop` is set, and `no drain` with no file.

### D4: The current sessions of the claim check

`claimVerdict` accepts `current` as a text or a list of texts. Rule 3 releases only when the session is in none. `drain-lib.mjs` gives `drainSession({ proc })`: the session of the drain file when its process record matches, else `undefined`. It does not read claims, so it has no import cycle. `capacity.mjs currentSession()` returns `[leadSession, drainSession()]` without `undefined` items, or `leadSession` alone. `reconcile.mjs` and `dispatch-check.mjs` pass it on with no change.

### D5: The dispatch rules

In `decide` of `flow-hook.mjs`, after the `hold` check and before the role checks, `drainRule(input, call)`:

1. With no drain that `applies`: no rule.
2. `session_id` is the drain session and no `agent_id`: refuse (class `correct`): `drain: this session (<id>) is the outgoing lead. It starts no agent. Follow the drain card: <path of drain-card.md>.`
3. `session_id` is the drain session with an `agent_id`: no rule.
4. A different session: the issue of the brief (`briefIssue`, else `textIssue`) in `ownedIssues`: refuse (class `correct`): `drain: #<n> is owned by the outgoing lead (agent <id> or land run). Wait for its handover mail.`

5. No drain file, and `endedSession()` is the session, with no `agent_id`: refuse as rule 2.

A fault of the drain read is logged, and no rule applies: a lost drain is better than a stop of all dispatches.

### D6: The counts

In `dispatchCheck` of `flow-hook.mjs`, for a different session during a drain that `applies`, add `outgoingCounts` to the values of `--implementers`, `--total`, and `--fable-running` that the line gives, before `dispatch`. `additionalContext` gets one line: `drain: added the agents of the outgoing lead: implementers +<a>, fable +<b>, total +<c>`.

### D7: The drain card, the Stop hook, and the resume text

`flow-scripts/drain-card.md` holds the drain card (in `flow-main`). Text, in short: start no agent; do not read or ack mail to `lead`, do no due item, do not write the lead sheet, run no `land.mjs` and no `dispatch-check.mjs`; delete the heartbeat cron and make one cron of 30 minutes that runs `control.mjs drain status`; at each agent return send one `handover` mail and take no next step; at `done` send `Result: drain done`, one notice to the concierge, delete the cron, end the turn; at `past-limit` send one notice to the concierge and stop no agent; at `STOP NOW` stop each agent and send `Result: stopped` for each; at `no drain` (the new lead ended the drain) send `Result: drain done` if not sent, send one notice to the concierge, delete the cron, end the turn. After `drain end`, a stop of `endedSession()` passes, and `drain-guard.mjs` refuses its writes while its process runs.

`lead-slot-hook.mjs` `hook`: before the slot count, read `drainStatus`. When it `applies` and `input.session_id` is the drain session: when `cardGiven` is not set, set it and block with the card; else pass. No row in `lead-stops.csv`.

`drain-status.mjs drainResume(input)` returns `{ mode, text }`:

- `outgoing` (the drain session, `source` not `resume`, the drain `applies`): the card.
- `dead` (the drain session, `source` is `resume`): `Your agents are dead. Send one handover mail. Stop.` and the mail form.
- `new` (a different session, a drain that applies): `DRAIN: the outgoing lead owns #a, #b. Do not dispatch for them and do not remove their worktrees.`
- `none`: empty text.

### D8: The guard

`drain-guard.mjs` reads stdin. With no drain that `applies`, or a different session: no output, exit 0. In the drain session it refuses (`permissionDecision: deny`, reason `drain-guard: refused: the outgoing lead <what>. Follow the drain card: <path>.`):

- `Edit`, `Write`, `MultiEdit`, `NotebookEdit` whose real path is `<state>/lead.md`.
- `Bash` whose command matches one of: `mail\.mjs\s+(read|ack)\b` with `--as\s+lead\b`; `due\.mjs\s+done\b`; `\bland\.mjs\b`; `\bdispatch-check\.mjs\b`; `sheet\.mjs\s+(row|add|drop)\b`; `lead\.md` with one of `>`, `tee`, `sed -i`, `mv`, `cp`, `rm`.

Each fault: exit 0 and no output. Each refusal adds one row to `hook-faults.csv` (hook `drain-guard`, class `correct`). The matcher of the entry: `Bash|Edit|Write|MultiEdit|NotebookEdit`. The entry points to `<state>/flow-main`, as the other hooks of the lead. `<state>/main/` holds only single copied files with no imports (ruling R2 named it; ruling R4 accepts flow-main).

### D9: The handover mail

`SENDERS` gets `outgoing`, and `KINDS` gets `handover`. `send` refuses: `handover` from a sender that is not `outgoing`; `outgoing` with a kind other than `handover` to `lead` or `notice` to `concierge`; a `handover` body without a line that starts with each of `Agent:`, `Result:`, `Report:`, `Change:`, `Next:`, except the body with the line `Result: drain done`. The reason names each missing line. The ID letter of `outgoing` is `x`.

### D10: The sheet lock

`sheet.mjs row|add|drop`: take the lock `<sheet>.lock` with `openSync(path, 'wx')`. On `EEXIST` wait 50 ms (`Atomics.wait`) and try again, for at most 5 s. A lock older than 30 s is removed one time. Then read, change, write `<sheet>.tmp-<pid>`, `renameSync` it to the sheet, and remove the lock in `finally`. No lock after 5 s: exit 1 with `sheet: the lock <path> is held`.

## Data Model

New: `drain.json`, `lead-pids.json`. Neighbour: the claims of the work events.

```mermaid
erDiagram
  DRAIN ||--|| LEAD_PID : "session"
  DRAIN ||--o{ CLAIM : "session"
  DRAIN { string session string since string until string by string cardGiven string stop }
  LEAD_PID { string session int pid int started string at }
  CLAIM { string id int issue string slot string session }
```

```mermaid
stateDiagram-v2
  [*] --> active: drain start
  active --> past_limit: until passed
  active --> done: no claim, no land run, 20 min idle or empty
  past_limit --> done
  active --> dead: process ended
  past_limit --> dead
  done --> [*]: drain end
  dead --> [*]: drain end
  active --> [*]: drain cancel
```

## Interfaces

```js
// drain-lib.mjs
export const DRAIN_FILE // join(CONTROL, 'drain.json')
export const readDrain = () => /* drain object | null; throws on bad JSON */ undefined
export const writeDrain = (drain) => undefined
export const claudeProcess = (proc, start) => /* { pid, started } | null */ undefined
export const recordLeadPid = (session, { proc = '/proc', start = process.ppid, now } = {}) => undefined
export const readLeadPids = () => /* { [session]: { pid, started, at } } */ undefined
export const processMatches = (proc, record) => /* boolean */ undefined
export const endedSession = ({ proc = '/proc' } = {}) => /* string | undefined */ undefined
export const drainSession = ({ proc = '/proc' } = {}) => /* string | undefined */ undefined
export const transcriptFile = (session) => /* path */ undefined
// drain-status.mjs
export const drainStatus = ({ now = Date.now(), proc = '/proc', claims, current } = {}) =>
  /* null | { drain, state: 'active'|'done'|'dead'|'past-limit', claims, lands } */ undefined
export const markEmpty = (status, now) => undefined
export const applies = (status) => /* boolean */ undefined
export const ownedIssues = (status) => /* number[] */ undefined
export const outgoingCounts = (status, limits) => /* { implementation, fable, total } */ undefined
export const landRuns = (proc, rootPid) => /* number[] */ undefined
export const drainResume = (input, deps) => /* { mode: 'outgoing'|'dead'|'new'|'none', text } */ undefined
export const DRAIN_CARD_FILE // join(import.meta.dirname, 'drain-card.md')
```

## Examples

```
$ node control.mjs drain start --by owner
drain started: session 3f2c… until 2026-12-12T14:00:00Z
$ node control.mjs drain start --by owner
control.mjs: a drain exists for the session 3f2c…: run drain status
$ node control.mjs drain status
DRAIN active session 3f2c… since 2026-12-12T10:00:00Z until 2026-12-12T14:00:00Z
agent sublead a1b2 #2087 implementation
land #2064
$ node control.mjs drain end --by lead
control.mjs: the drain has 1 live agent and 1 land run: wait, or give --now
$ node mail.mjs send --from outgoing --to lead --kind handover --ref "#2087" "Agent: sublead a1b2
Result: done
Report: /workspace/.agent/wishem/reports/2087/sublead.txt
Change: .claude/worktrees/2087-x, #2110
Next: gate runner"
2026-12-12T11-02-00Z-x412
```

## Failure Modes

| Failure                                       | Behavior                                                                                     | Recovery                                                                                                                  |
| --------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `drain.json` is not valid JSON                | `flow-hook` logs it and applies no drain rule; `drain-guard` permits; `drain status` exits 1 | `drain cancel`, then `drain start`                                                                                        |
| No process record of the session              | state `dead`; no hook applies                                                                | the new lead follows "The agents of an earlier session", then `drain end`; `drain start` refuses a session with no record |
| PID reused by a new process                   | start time differs: `dead`                                                                   | as above                                                                                                                  |
| The drain names a wrong session               | the lead of that session gets refusals that name the drain                                   | mail; `drain cancel`                                                                                                      |
| Two `drain start` at the same time            | the second sees the file, or both write; the last write wins, with the same session          | `drain status` shows the one session                                                                                      |
| Two sheet writes at the same time             | the lock serializes them                                                                     | a lock older than 30 s is removed                                                                                         |
| The outgoing process ends early               | `dead`; claims of the session release as `other session`                                     | as row 2                                                                                                                  |
| `--now` with no reaction of the outgoing lead | `STOP NOW` stays                                                                             | the owner closes the terminal: `dead`                                                                                     |

## Risks / Trade-offs

- [The new lead's `lead-slot-hook` sees the agents of the outgoing session as `lost` until the lead edits `agents-lib.mjs`] → The Stop hook asks for dispatches; the dispatch hook still refuses at the caps (D6).
- [`drainStatus` reads the work events and the logs at each hook call] → Only when a drain file exists.

## Migration Plan

1. Merge. Refresh `flow-main` (`flow/starting-the-lead.md`).
2. The lead (ruling R2), with a backup of each file: in `<state>/resume-hook.mjs`, add `drain-lib.mjs`, `drain-status.mjs`, `drain-card.md`, and their imports to the copy list, and call `drainResume(input)`: for `outgoing` and `dead` give only its text; for `new` add its text to the control block. In `<state>/tools/agents-lib.mjs` `scanAgents`, an agent of `drainSession()` is not `lost`. Run `tools/agents-lib.test.mjs` through `heavy.mjs`, and commit in the git repository of `tools/`.
3. Refresh `flow-main` again before the lead sends the settings entry to the owner. The owner adds the entry of `flow/lead-handover.md` "The steps of the owner" to `~/.claude/settings.json`.
4. The live trial of #2101.

Rollback: `drain cancel`. Revert the commit. The file `control/hook-off` turns off `flow-hook`; remove the guard entry.

## Package Impact

No package. `nodejs/wishem/docs/flow-scripts/` and `nodejs/wishem/docs/flow/` are in no package. The changeset is empty.

## Open Bug issues

No open `Bug` issue of `app:wishem` touches these files. In-flight changes on the same files: #2029 (`lead-slot-hook.mjs`), #2031 (`bash-hook.mjs`, `shell-words.mjs`), #1956 (`flow-hook.mjs`, `lead-slot-hook.mjs`, `hook-faults.mjs`, `dispatch-check.mjs`), and #2067 (`mail-lib.mjs`, `mail.mjs`). Rebase on the one that merges first.

## The test guide

From the root of the worktree, in one shell. `F=nodejs/wishem/docs/flow-scripts`. The results are the results after the change.

1. `S=$(mktemp -d $PWD/.superpowers/tg-XXXX) && mkdir -p $S/control $S/work $S/p/-workspace-opus && echo '{"caps":{"implementers":4,"total":9,"fableSlots":2,"milestoneSlot":1,"uiRuns":4},"heavySlots":6,"testWorkers":3,"stops":{"anonPct":80,"memoryPsi":10,"minFreeGb":10,"maxLogAgeMinutes":3},"pace":{"targetUnitsPerHour":30,"slotDownAbove":38,"slotUpBelow":24,"weekEnd":"2099-01-01T00:00Z"},"notify":{"mailToOwner":true,"minIntervalMinutes":10,"urgentBypass":true},"gates":{}}' > $S/control/limits.json && touch $S/p/-workspace-opus/s1.jsonl && export WISHEM_STATE_DIR=$S WISHEM_PROJECTS_DIR=$S/p`. Result: no output.
2. `node $F/control.mjs drain start --by owner --session s1`. Result: exit 1, `has no live process record`. Then `echo '{"s1":{"pid":'$$',"started":'$(awk '{print $22}' /proc/$$/stat)',"at":"x"}}' > $S/control/lead-pids.json && node $F/control.mjs drain start --by owner --session s1`. Result: `drain started: session s1 until …`. Run it again: exit 1.
3. `node $F/control.mjs drain status`. Result: `DRAIN active` (the process matches, and the transcript is new). `touch -d '-30 min' $S/p/-workspace-opus/s1.jsonl` and run it again. Result: `DRAIN done`. Write the record with `"started":1` and run it again after a `touch` of the transcript. Result: `DRAIN dead`.
4. Write the right record again, `touch $S/p/-workspace-opus/s1.jsonl && node $F/control.mjs drain status` (Result: `DRAIN active`), then `echo '{"session_id":"s1","tool_name":"Bash","tool_input":{"command":"node mail.mjs read --as lead"}}' | node $F/drain-guard.mjs`. Result: a `deny` with `drain-guard`. With `"session_id":"s2"`: no output, exit 0.
5. `node $F/mail.mjs send --from outgoing --to lead --kind handover "Agent: x"`. Result: exit 1, names `Result:`.
6. `node $F/control.mjs drain cancel --by owner && ls $S/control/drain.json`. Result: no such file.

## Tests and fixtures

No test reads the real state folder, `/proc`, or `~/.claude`. Use `control-fixture.mjs` state folders, a fake `/proc` folder (`<proc>/<pid>/stat`, `cmdline`), and a fake projects folder.

- `drain-lib.test.mjs`: `claudeProcess` (direct parent, through a shell, no `claude` in 10 steps, a name with spaces and `)`); `recordLeadPid` (keeps 20); `processMatches` (same, other start, missing); `drainSession`.
- `drain-status.test.mjs`: each state and the order of D3; `ownedIssues` and `outgoingCounts` (zeros when not `applies`); `landRuns` (descendant only); `drainResume` (each mode).
- `control.test.mjs`: each command and refusal of D1 (also a session with no live process record).
- `claim-check.test.mjs`, `capacity.test.mjs`: a list `current`.
- `flow-hook.test.mjs`: D2, each rule of D5, D6 (the spec scenario of the caps), a bad drain file.
- `lead-slot-hook.test.mjs`, `drain-guard.test.mjs`, `mail.test.mjs`, `sheet.test.mjs` (10 child processes held at a lock; a stale lock; a held lock): the cases of D7 to D10.
