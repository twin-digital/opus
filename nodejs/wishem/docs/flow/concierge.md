# The concierge, the control folder, and the mail

Read this file before you send or read mail, when a hook prints a line that starts with `MAIL`, when you apply a rule or a limit that the concierge sends, and when the owner starts the concierge.

## The two sessions

The owner decided on 2026-12-09 that two sessions do the autonomous work.

- **The lead agent** directs the work. It dispatches, merges, and keeps the record. The owner does not type in the terminal of the lead agent. That terminal stays as the emergency path. The lead agent sends each decision and question for the owner to the concierge by mail (kind `question` or `notice`), and does not write it as chat text. It answers in its own terminal only when the owner types there. It ends each turn with one line that gives the state of the work.
- **The concierge** talks with the owner. It runs on opus. It is idle between the requests of the owner. It writes what the owner says to the control folder, and it sends mail to the lead agent.

The two sessions share two folders of the state folder `<state>`:

- `control/`: the control folder.
- `mail/`: the mailbox.

The two folders are local. They are not in the repository. The scripts for them are in [`flow-scripts`](../flow-scripts/) (see [scripts](scripts.md#the-scripts)).

## What the concierge can do

**With no question to the owner**, the concierge can:

- Read each state file and the repository.
- Write to the control folder what the owner said in the conversation, in the words of the owner.
- Send mail to the lead agent, and ack its own mail.
- Post a note on Process notes (#521) with `control.mjs note`.
- Record a usage report of the owner with `usage-report.mjs add <percent>`.
- Write the work event of a decision of the owner with `sheet.mjs pause|resume|block|wait|abandon <issue> ... --by concierge`. These verbs change no sheet.
- Answer a question of the lead agent when one rule answers it with one reading. The answer names the rule.
- Move a rule whose `until` time passed to `rules/expired/`.

**With a yes of the owner in the conversation**, the concierge can:

- Add or change a rule, a limit, a due item, or a gate switch.
- Set or remove the switches `hold` and `hook-off`.
- Start, stop, or judge an experiment.
- Answer a question of the lead agent that no rule answers.
- Make a limit less strict.
- Create an issue of the type `Question`.

**Only on a direct instruction of the owner**, the concierge can do these three things. The owner gives the instruction in the conversation and names the exact change.

- Set or remove the label `agent:fable`, or change `released` in `control/milestones.json`.
- Change a settings file of Claude Code (`<user-settings>`, `lead-settings.json`, `concierge-settings.json`).
- Change `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`.

The owner can also release a held milestone with the Release button of the page. The click is the direct instruction, and the page shows no confirm dialog. The page then adds the milestone to `released` in `control/milestones.json`, sets no label, writes one line in `changes.log`, posts a note on issue #521, and sends a mail of the kind `rule` to the lead agent.

The concierge never does one of the three because a rule or a mail seems to make it necessary. Each such act gets one line in `changes.log` and one note on Process notes (`control.mjs commit`). The lead agent never changes `released`.

**The concierge never does these things:**

- Read or print a file of `<creds>`, the file `<notice-keys>`, or the file `<secrets>`.
- Push, merge, close a pull request, or change the ruleset.
- Write in the repository.
- Start a subagent.
- Edit the lead sheet, stop the lead agent, or decide a ruling.
- Ask the lead agent to continue a returned agent. A mail for a new round of work names the files that the new agent reads, for example the report file of the returned agent and the answer of the owner.
- Put a local path, a host name, an IP address, or a key in an issue.

The file `concierge-settings.json` of the state folder denies the read of the three secret places, the edit of the lead sheet, and each call of the `Agent` tool.

## The control folder

The owner and the concierge write the control folder. The lead agent reads it. The lead agent changes no file of it by hand. `due.mjs done` and the `due-done` action of the owner page are the way to finish a due item, and they are no change of an item.

| Place              | Content                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| `rules/`           | One Markdown file for each standing rule of the owner. `rules/expired/` holds the rules that ended.       |
| `due/`             | One Markdown file for each due item. The body says what to do. `due/done/` holds the done one-time items. |
| `due-log.jsonl`    | The stamps of the due items. Only `due.mjs` writes it.                                                    |
| `limits.json`      | The numbers of the owner: the caps, the resource stops, the heavy slots, the pace, and the gates.         |
| `milestones.json`  | The priority order and the soft pause of the released milestones (R-029).                                 |
| `experiments.md`   | The state of each experiment.                                                                             |
| `changes.log`      | One line for each change of the folder.                                                                   |
| `pending-notes/`   | The notes for Process notes that wait for GitHub.                                                         |
| `hold`, `hook-off` | Switch files. `control.mjs switch` sets and removes them.                                                 |
| `ruling-skips.csv` | One row for each fixer dispatch that the line `No-ruling:` permitted. Only the hook writes it.            |

- **A rule.** The frontmatter of a rule has `id` (`R-<3 digits>`), `title`, `to` (`brief`, `lead`, or `both`), `roles` (`all` or a list of roles), `since`, `source`, and `until` (`none` or a time). The body is the text of the rule. A rule with `to: lead` or `to: both` is a rule for the lead agent. `control.mjs rules --lead` prints these rules. `control.mjs rules --role <role>` prints the rules for a brief of one role.
- **A due item.** The frontmatter has `id`, one of `every` (`30m`, `8h`, `2d`) and `at` (a time), and `on` (`true` or `false`). The frontmatter can have `since` (a time). `since` is the identity of the item. An item with no `since` has the birth time of its file, to the second. The control page writes `since` for a new item and keeps it on a change. A bad `since` is a fault of `control.mjs check`. Before you do a due item, run `due.mjs start <id>`. After you do it, run `due.mjs done <id>`. The `Stop` hook of the lead agent blocks a stop while an item with `every` is late by more than its interval and has no `start` record after its last `done`. An item whose body starts with `For the concierge only` never blocks. The reason names the item and its file. The item `board-sync` needs `--step2 <text>`. A done item with `at` moves to `due/done/`.
- **The facts of the machine.** The rule "the folders of the machine" holds each path of the machine that the flow files name, and the rule R-001 holds the folder of Node.js (see [The facts of the machine](../autonomous-flow.md#the-facts-of-the-machine)).
- **The numbers that apply.** `limits.json` holds the numbers that apply. A change of a number applies at the next call of a script, with no pull request.
  - `dispatch-check.mjs` reads the caps (`caps.implementers`, `caps.total`, `caps.fableSlots`, `caps.milestoneSlot`) and the resource stops (`stops.anonPct`, `stops.memoryPsi`, `stops.minFreeGb`, `stops.maxLogAgeMinutes`).
  - `heavy.mjs` reads `heavySlots`, the maximum number of heavy slots (1 to 10). The file `heavy-slots` of the state folder can give a lower number (see [limits](limits.md#the-slots)).
  - The mail script reads `notify.mailToOwner`, `notify.minIntervalMinutes`, and `notify.urgentBypass`, and the page of the owner reads `ui.port`. Only `heavy.mjs` reads `testWorkers`. `capacity.mjs` reads `caps.uiRuns` and reports it in the line `UI START`. `ui-room.mjs` reads `caps.uiRuns` and `stops.dockerMemPct`. `pace-check.mjs` reads `pace`, with `pace.windowHours` and `pace.weekBandPoints`. `lead-slot-hook.mjs` reads `pace.slotDownAbove`.
  - The values of `limits.mjs` are the defaults. A default applies to each value that the file does not give. `control.mjs limit` can set such a value.
  - A cap, a stop, a number of heavy slots, a gate switch, or the switch `breakTest.enabled` that is not valid is a fault of `control.mjs check`, and `dispatch-check.mjs` then refuses each dispatch. Its line tells the lead agent: `Send a request mail to the concierge.`
  - `control.mjs check` prints one line `DIFFERS <path>: limits.json gives <n>, autonomous-flow.md gives <m>` for each number that differs from the flow file. Such a line is not a fault. The flow pull request of step 6 of [How a message of the owner becomes a rule](#how-a-message-of-the-owner-becomes-a-rule) removes it.
- **The gates.** `control.mjs gates` prints each gate of the flow with its current values and its switch. The ruling gates G1 to G4 each have one switch in `limits.json`: `gates.G1` to `gates.G4` (see [The ruling gates](rulings.md#the-ruling-gates)). The value `false` turns a gate off, for example `control.mjs limit gates.G2 false --by owner`. A gate is on when the file does not give its switch. The switch `breakTest.enabled` (default `false`) is not a gate: the hook refuses a dispatch with the role `break-test` while it is not `true`; the rule "Start no break-test" covers the other ways (see [break-tests](break-tests.md)). The switch `gates.hookCheck` is for the dispatch check of the hook (see [The dispatch hook](briefs-and-reviews.md#the-dispatch-hook)): with `false`, the hook runs no `dispatch-check.mjs`, and the lead agent runs it itself. The line of G2 gives the number of rows of `ruling-skips.csv`: the total, the rows of the lead agent, and the rows of the subagents. Give these numbers in the status when the owner asks about the rulings.
- **The switches.** The dispatch hook (`flow-hook.mjs`) refuses each dispatch while the file `hold` exists, and does nothing while the file `hook-off` exists (see [The dispatch hook](briefs-and-reviews.md#the-dispatch-hook)). The status of the concierge and the page of the owner show the two files. The lead agent also stops its dispatches when it reads a `hold` mail (see "The mail").
- **Each change is recorded.** `control.mjs` adds one line to `changes.log` and posts one note on Process notes for each change that it makes. After an edit by hand, run `control.mjs check`, then `control.mjs commit --by <who> "<what changed>"`.
- **A note is public.** `control.mjs note` refuses a text that holds a local path, an IP address, a host name, or a text that looks like a key. When GitHub does not answer, the note waits in `pending-notes/`. `control.mjs notes-flush` posts the notes that wait.

### How a message of the owner becomes a rule

1. The owner tells the concierge.
2. The concierge writes the narrow reading and the full reading of the message. When the two readings differ, it asks the owner at once.
3. The concierge writes the rule, the due item, or the limit, with the exact words of the owner and the time.
4. `control.mjs` checks the format, adds the line to `changes.log`, and posts the note on Process notes. The lead agent adds no second note for this rule.
5. The concierge sends one `rule` mail to the lead agent.
6. For a cap or a limit that [`autonomous-flow.md`](../autonomous-flow.md) must show, the concierge sends a `request` mail. The lead agent starts the flow pull request, with the opus review. The number applies from `limits.json` before that pull request.

## The due item ui-sweep

The concierge writes the file `control/due/ui-sweep.md` with this text:

```markdown
---
id: ui-sweep
every: 2h
on: true
---

Run `GH_ORG=twin-digital gh api -X POST repos/twin-digital/opus/actions/workflows/ui-sweep.yaml/dispatches -f ref=main`. This starts the workflow `UI sweep` on `main`. Do no local run. After exit code 0, run `due.mjs done ui-sweep`. When the call fails, do not run `due.mjs done`: the item stays due, and the lead agent makes the call again at the next due check.
```

To stop the sweep, the concierge sets `on: false`. The sweep is described in [The UI sweep](../autonomous-flow.md#the-ui-sweep) and in [scripts](scripts.md#ui-sweepmjs).

## The due item retrospective

The concierge writes the file `control/due/retrospective.md` with this text:

```markdown
---
id: retrospective
every: 8h
on: true
---

Run `node <flow-scripts>/due.mjs start retrospective`. Start one fixer with the brief `<state>/briefs/facts-retro.md` (copy `nodejs/wishem/docs/briefs/facts-retro.md` of `<state>/flow-main` to that place and fill the period). The fixer runs `lead-fault.mjs rotate`: do not run it again. Read `flow/retrospective.md`. Do the retrospective with the facts of that fixer. Before `due.mjs done`, run `node /workspace/.agent/wishem/tools/minor-log.mjs rotate`. When it prints a pool file, run `node /workspace/.agent/wishem/tools/minor-review.mjs <that file>` (R-042), and put its line `MINOR REVIEW ...` in the report. Then run `due.mjs done retrospective`.
```

The first step of the item is one command. The brief does the collection of facts.

## The mail

One file is one message. A message for the lead agent is in `mail/to-lead/`. A message for the concierge is in `mail/to-concierge/`. A message for the concierge is a message for the owner.

```markdown
---
id: 2026-12-09T05-12-03Z-c014
from: concierge
to: lead
kind: rule
priority: next
sent: 2026-12-09T05:12:03Z
ref: R-014
owner-said: 'the exact words of the owner'
---

Do: <the exact step>.
```

- `id`: the script makes it from the time, the first letter of the sender, and a count.
- `from`: `lead`, `concierge`, or `owner`. `to`: `lead` or `concierge`.
- `kind`: one of the kinds of the table below.
- `priority`: `now`, `next` (the default), or `info`. The reader gets the `now` messages first.
- `ref` (optional): a rule ID, an issue, or the ID of the mail that this message answers.
- `owner-said` (optional): the exact words of the owner.
- The body has at most 15 lines. It says what the reader must do. Put the detail in a file, and give its path. A `request` for a new round never says 'the same agent'.

| Kind       | Meaning                                                                          |
| ---------- | -------------------------------------------------------------------------------- |
| `rule`     | A rule of the control folder is new or changed. `ref` is the ID of the rule.     |
| `limit`    | A value of `limits.json` changed.                                                |
| `request`  | The reader does one step, for example the lead agent starts a flow pull request. |
| `question` | The sender needs an answer.                                                      |
| `answer`   | The answer to a `question`. `ref` is the ID of the question.                     |
| `notice`   | A fact that needs no answer.                                                     |
| `hold`     | The lead agent starts no subagent until a `release` mail.                        |
| `release`  | The `hold` ends.                                                                 |

The commands, from the root of a worktree:

```bash
node nodejs/wishem/docs/flow-scripts/mail.mjs send --from lead --to concierge --kind question [--priority now] [--ref <id>] "<text>"
node nodejs/wishem/docs/flow-scripts/mail.mjs read --as lead
node nodejs/wishem/docs/flow-scripts/mail.mjs ack <id> --as lead [--note <text>]
```

### When the lead agent reads its mail

- The lead agent does not poll the mailbox.
- The resume hook prints one line when mail waits, at the start of a session and after each compact: `MAIL <n> for the lead[, <n> now] (oldest <n> min): run node <path>/mail.mjs read --as lead; apply each message, then ack it`.
- When a hook prints that line, run the command of the line.
- The resume hook also prints the due items that are due and the rules of the control folder for the lead agent.
- The resume hook also prints the work snapshot: the line `Work state (...)`, the summary line, the line `SLOTS`, the line `Milestone order`, a full row for each of at most 8 flagged issues, the other issues in work as short tokens `#<n> <stage>`, and one line `N more` (see `work-state.mjs` in [scripts](scripts.md)).

### The ack rule

1. Read the message.
2. Apply it: do the step that the body gives.
3. Then run `mail.mjs ack <id> --as <reader>`. Add `--note <text>` when the result is not the plain step.
4. When the work of the message is not done, add one item to the `Open promises` line of `lead.md` first (R-026), and name the item in the note by its mail id or its issue number. `mail.mjs ack` refuses a note that has the word `queued`, `applying`, `will`, `later`, or `waits` and names no item of that line.

- Do not ack a message before you apply it.
- The ack moves the file to `mail/done/` and adds one row to `mail/log.csv`.
- A message with no ack stays in its folder, and the hook prints it again.
- The ID makes a second delivery safe. Before you apply a message a second time, examine if its step is already done.
- Only the reader of a message can ack it.
- The `Open promises` line is one line of `lead.md`: `| ## Open promises (R-026): <item> | <item> | ... |`. Each item starts with its mail id or its issue number.

### A message for the owner

- A mail to the concierge can send one notice to the phone of the owner: `mail.mjs` runs `notify.mjs` of the state folder. Do not send a second notice for the same message. The value `notify.mailToOwner` of `limits.json` turns this notice off. The mail script sends at most one notice for each `notify.minIntervalMinutes` of `limits.json`. A mail with the priority `now` does not wait for the interval when `notify.urgentBypass` is `true`. Each notice that goes out starts a new interval. The notice lists each mail to the concierge since the last notice. A mail inside the interval starts a timer that sends the notice at the end of the interval. The time of the last notice and the id of its last mail are in `mail/notify-state.json` of the state folder.
- The concierge is idle between the requests of the owner. It reads its mail in the status block at the next request of the owner.
- The concierge tells the owner what the message asks. After the owner answers, the concierge sends an `answer` mail with the ID of the question in `--ref`, then acks the question.
- Which question goes by mail, and which question gets an issue, is in [discovery-and-notices](discovery-and-notices.md#the-channel-of-a-question).

### Delivery and ack

| Case                                                        | Result                                                                                                                                                             |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The lead agent is down.                                     | The mail waits. The resume hook prints the line at the start of the next session. The status of the concierge shows the age of the oldest message.                 |
| The lead agent compacts after the read and before the ack.  | The message is still in its folder. The resume hook prints the line again.                                                                                         |
| The concierge is down, or it compacts.                      | No message is lost. The concierge reads its status block first.                                                                                                    |
| GitHub access is stalled.                                   | `control.mjs` puts the note for Process notes in `control/pending-notes/`. The status of the concierge shows the count. `control.mjs notes-flush` posts the notes. |
| The resume hook cannot read the control folder or the mail. | The hook prints one line with the cause, and the session continues. Run `mail.mjs read --as lead` and `control.mjs check` to find the fault.                       |
| The two sessions want to write one file.                    | Only the owner and the concierge write the control folder. Only the lead agent writes the lead sheet. Each session writes the mailbox only with `mail.mjs`.        |

## The status of the concierge

A `UserPromptSubmit` hook of the concierge runs `<state>/tools/concierge-status.mjs` at each request of the owner. The script prints one summary line and then alert lines. The summary line starts with `WISHEM <time>Z` and gives the state of the lead process, the count of the mail for the owner, the count of the mail for the lead (`LATE` after 30 minutes), the due items, the switches that are on, the notes that wait, and the alerts `MEMORY`, `CREDENTIALS`, and `HOOK ERRORS`. A credential shows only when its state is not `ok`. Each alert line gives one mail for the owner, or one flagged issue of the work snapshot (at most 5). The script prints no other part.

At each request of the owner, run `node nodejs/wishem/docs/flow-scripts/state.mjs` when the summary line shows `LATE` or the lead has no tool call for 20 minutes. For each line `MAIL UNREAD lead ...` and each line `LEAD IDLE ...`, send one `request` mail with the priority `now` to the lead, and tell the owner. Apply each line `MAIL UNREAD concierge ...` before the request of the owner.

## How the owner starts the concierge

Run these commands in a second terminal of the devcontainer:

```bash
cd <state>/concierge
claude --settings <state>/concierge-settings.json --name wishem-concierge
```

- The folder `concierge/` holds the card of the concierge as its `CLAUDE.md`.
- `concierge-settings.json` holds the model, an `autoCompactWindow` of 100000, the permissions, and the two hooks of the concierge.
- Use `/clear` between topics. The status block gives the state again.

## The page of the owner

`<state>/tools/control-ui.mjs` serves one web page for the owner. The page shows and changes the limits, the rules, the due items, the switches, and the mail. It shows the experiments, the change log, and the status of the concierge.

```bash
node <state>/tools/control-ui.mjs [--port <n>]
```

- The script lives only in the folder `tools/` of the state folder. It imports the shared modules from `flow-main`.
- The owner starts it and stops it. The lead agent and the concierge do not need it.
- The server listens only on `127.0.0.1`. The port is `ui.port` of `limits.json` (default 4790).
- The start prints the address with a token. Each write needs the token.
- A write of the page uses the functions of `control.mjs`, `mail.mjs`, and `milestone-control.mjs`. Thus it gets the same format check, the same line in `changes.log`, and the same note. The writer of such a change is `owner (page)`.
- The page has the tabs Work and Metrics. The tab Work reads `/api/work`: the snapshot of the issues in work, from the worktrees and from GitHub (`gh api`, REST only, at most one read in 10 minutes). The tab Metrics reads `/api/metrics`: the series from the transcripts of the agents, the files of the state folder, and GitHub (REST only, one read in 10 minutes).
- The page sets no label. The Release button adds a milestone to `released` in `control/milestones.json`. The page changes no settings file, and shows no secret file.
