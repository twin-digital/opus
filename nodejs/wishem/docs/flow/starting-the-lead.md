# How the owner starts the lead session

This file is for the owner. A name of the table [The facts of the machine](../autonomous-flow.md#the-facts-of-the-machine), such as `<state>`, is a fact of the machine: replace it with its value. This file gives the command that starts the lead session (a sonnet lead; see [rulings](rulings.md)) and the steps that turn on the dispatch hook and the custom agents.

## The start

1. Make sure that no other lead session runs, except the session of the drain file (`control.mjs drain status`; see [lead-handover](lead-handover.md)): `pgrep -af 'claude .*lead-settings.json'` prints nothing, or only that session.
2. Make sure that Node.js 26 is at the path of the command below: `<node-bin>/node --version` prints `v26.13.1`. The Dockerfile installs it there. Node.js 24 is not installed in the container.
3. Make the copy of the flow scripts and of the agent files (see [The dispatch hook and the custom agents](#the-dispatch-hook-and-the-custom-agents), step 1).
4. Run these commands in a terminal of the devcontainer.

   ```bash
   cd <repo>
   AGENTS="$(node "$(readlink -f <state>/flow-main)/nodejs/wishem/docs/flow-scripts/agents.mjs")" &&
     PATH=<node-bin>:$PATH \
       claude --model claude-sonnet-5-5 \
         --settings <state>/lead-settings.json \
         --name wishem-lead \
         --agents "$AGENTS" \
         "Continue as the Wishem lead agent."
   ```

Start a new session. The lead sheet holds the state.

## What each part does

- **`cd <repo>`.** The resume hook does its work only when the session starts in `<repo>`.
- **`PATH=<node-bin>:$PATH`.** The session, its hooks, and each subagent then use Node.js 26, which the root `package.json` requires. `check-change.mjs` refuses a run on another major version.
- **`--model claude-sonnet-5-5`.** The model of the lead agent. `lead-settings.json` holds the same value in `model`, so a later `--resume` keeps it. The flag wins over the file. Each subagent gets its model from its Agent call, and `dispatch-check.mjs --role <role> --model <model>` checks the model that the lead agent names. Give `model` on each Agent call: a call with no model runs on the model of the settings, which is sonnet.
- **`--settings <state>/lead-settings.json`.** The file holds:
  - `model`: `claude-sonnet-5-5`.
  - `autoCompactWindow`: `200000`. A compact then occurs near 165k tokens. Reasons: the window fits the standard context of 200k tokens of sonnet, so the session does not need the 1M context. The first call after a compact has about 80k to 90k tokens, so one cycle has about 80k tokens of work. `tokens.md` shows that a window below about 150000 costs more than it saves. A smaller context also helps a sonnet model to follow the rules. The lead agent runs `compact-stats.mjs --windows 150000,200000,250000` at each retrospective, and tells the owner when another window saves more than 5 %.
  - `hooks`: seven entries, one for each of the events `SessionStart`, `PreCompact`, `PreToolUse`, `PostToolUse`, `SubagentStop`, `Stop`, and `UserPromptSubmit`. Each entry runs `hook-dispatch.mjs`, which runs these rows of `hook-rules.json`: `resume`, `no-subagent-compact`, `dispatch`, `control-write`, `send-message`, `bash-rules`, `container-kill`, `designer-guard`, `dispatched`, `returned`, `reap`, `slots`, and `clock` (see [The dispatch hook and the custom agents](#the-dispatch-hook-and-the-custom-agents), step 2).
  - `env`: `{ "HUSKY": "0" }`. Each subagent inherits it, so `git commit` and `git push` start no repository hook (`pnpm lint`, `pnpm build`, `pnpm test` of all packages). `concierge-settings.json` holds the same `env`. Each session must have this setting.
- **`--name wishem-lead`.** The name of the session in the list of `--resume`.
- **`AGENTS="$(node .../agents.mjs)" &&` and `--agents "$AGENTS"`.** The custom agents of the roles, as JSON (see [The custom agents of the roles](briefs-and-reviews.md#the-custom-agents-of-the-roles)). `agents.mjs` makes the JSON from the files of `flow/agents/`. The command runs `agents.mjs` by the real path of `flow-main` (`readlink -f`). The agents then exist only in the lead session and its subagents, and not in each session of the repository. When `agents.mjs` finds a fault, it prints the fault and no JSON, and the `&&` stops the commands before the session starts. Correct the fault and start again. Do not start the session with no custom agent while the dispatch hook is on: the hook then refuses each dispatch of a role of `AGENT_ROLES` that is not in `GENERAL_ROLES`.
- **The prompt.** The hook gives the steps. The prompt only starts the first turn.

- **`HUSKY=0`.** To make sure that the setting `env` is on, run `echo $HUSKY` in the session (it must print `0`). Then run `node nodejs/wishem/docs/flow-scripts/husky-probe.mjs` with no `HUSKY=` prefix (it must exit 0). A prefix sets the value for the probe only, and the probe then does not check the session.

The permission mode comes from `<user-settings>` (`bypassPermissions`). That file also holds `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`.

To continue the same session after a stop of the terminal, run the same command with `--resume <session id>` in place of the prompt.

## The dispatch hook and the custom agents

The dispatch hook (`flow-hook.mjs`) and the custom agents go together: the hook refuses a general-purpose dispatch with the role of a custom agent. See [The dispatch hook](briefs-and-reviews.md#the-dispatch-hook).

1. **Make the copy.** The main checkout is not always on `main`, so the hook and the start command use a copy of the files of `origin/main` in the state folder. Run the command again after each flow change of these files that is merged. `<state>/flow-main` is a symlink to a versioned folder `flow-main-<UTC time>`. The command extracts the new copy to a new versioned folder, checks it, and then switches the symlink with one atomic rename. A hook that runs during the refresh reads the old copy or the new copy, never a missing or half-written one. The new copy has only the files of `main`, so a file that `main` no longer has does not stay. `<state>` is `/workspace/.agent/wishem`.

   ```bash
   node <state>/flow-main/nodejs/wishem/docs/flow-scripts/refresh-flow-main.mjs
   ```

   With no `flow-main` (the first start), run the script from the files of `origin/main` in a worktree of `<repo>`: `node <worktree>/nodejs/wishem/docs/flow-scripts/refresh-flow-main.mjs`. The script fetches `origin/main`, extracts the files into a new folder, runs `agents.mjs` on it, checks `hook-rules.json` of the new folder with `loadRules`, and switches the link with one atomic rename. A bad table gives `refresh-flow-main: FAILED: hook rules: ...; flow-main is not changed`, and `flow-main` stays as it was. `land.mjs` and `after-merge.mjs` refuse to run from a copy that differs from `origin/main`: refresh after each merge that changes `nodejs/wishem/docs/flow-scripts/`. Then run `node <state>/flow-main/nodejs/wishem/docs/flow-scripts/flow-copies.mjs` and read its at most 10 lines (`--all` gives each copy): a lead must not run a script from an `other` copy.

   If a step fails, the script prints `refresh-flow-main: FAILED: ...; flow-main is not changed` and exits 1. The one change to `flow-main` is a rename. It is one rename, so the name `flow-main` always points to a full copy. A new folder that a failed refresh leaves is removed by a later refresh. The cleanup removes only real folders named `flow-main-<UTC time>` that sort below the new folder. It keeps the previous target and the 3 newest of them. It never removes another name, a link, or a newer folder. A hook that started before the refresh then finds its files. A long-running process that imports files through `flow-main` (for example `tools/control-ui.mjs` of the state folder) holds the real path of the folder that it started from. Restart it after the refresh. Paths with `flow-main-<UTC time>` in the output of a script (for example from `mail.mjs`) work until 3 more refreshes pass.

   **One-time conversion.** If `<state>/flow-main` is a real folder (not a symlink), run these commands once, before the command above. They rename the folder to a versioned name and make the symlink. A hook that runs between the two commands finds no `flow-main`, so run them while the lead session does not run.

   ```bash
   STATE=<state>
   if [ -d "$STATE/flow-main" ] && [ ! -L "$STATE/flow-main" ]; then
     OLD="flow-main-$(date -u +%Y%m%dT%H%M%S%N)Z-old"
     mv -T "$STATE/flow-main" "$STATE/$OLD" &&
       ln -sfn "$OLD" "$STATE/flow-main.tmp" && mv -T "$STATE/flow-main.tmp" "$STATE/flow-main"
   fi
   ```

2. **Put the entries of the dispatcher in the settings file.** The owner or the concierge sets the object `hooks` of `<state>/lead-settings.json` to these seven entries. No entry has a `matcher`. The keys `model`, `autoCompactWindow`, and `env` stay. The lead agent does not change a settings file.

   ```json
   {
     "hooks": {
       "SessionStart": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "node <state>/flow-main/nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs",
               "timeout": 30
             }
           ]
         }
       ],
       "PreCompact": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "node <state>/flow-main/nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs",
               "timeout": 30
             }
           ]
         }
       ],
       "PreToolUse": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "node <state>/flow-main/nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs",
               "timeout": 30
             }
           ]
         }
       ],
       "PostToolUse": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "node <state>/flow-main/nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs",
               "timeout": 30
             }
           ]
         }
       ],
       "SubagentStop": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "node <state>/flow-main/nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs",
               "timeout": 30
             }
           ]
         }
       ],
       "Stop": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "node <state>/flow-main/nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs",
               "timeout": 30
             }
           ]
         }
       ],
       "UserPromptSubmit": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "node <state>/flow-main/nodejs/wishem/docs/flow-scripts/hook-dispatch.mjs",
               "timeout": 30
             }
           ]
         }
       ]
     }
   }
   ```

   The dispatcher reads `flow-scripts/hook-rules.json` at each call, and runs the rows of the event whose match applies (see [The hook dispatcher](briefs-and-reviews.md#the-hook-dispatcher)). The rows are:

   - `resume` (`SessionStart`, `startup|clear|compact|resume`) runs `<state>/resume-hook.mjs`, which copies the flow files of `origin/main` to `<state>/main/`, records the compacts, and adds the resume steps and the lead sheet to the context.
   - `no-subagent-compact` (`PreCompact`, `auto`) runs `<state>/no-subagent-compact.mjs`, which stops the compact of a subagent.
   - `dispatch` (`PreToolUse`, `Agent`) runs `flow-hook.mjs` for the dispatches, with the gates G1 and G2.
   - `control-write` (`PreToolUse`, `Edit|Write|MultiEdit|NotebookEdit`) runs `flow-hook.mjs` for the gate G4, which refuses a write in the control folder (see [The ruling gates](rulings.md#the-ruling-gates)).
   - `send-message` (`PreToolUse`, `SendMessage`) runs `send-message-hook.mjs`, which refuses a message to a returned subagent.
   - `bash-rules` (`PreToolUse`, `Bash`) runs `bash-hook.mjs`, which refuses the forbidden commands of a subagent and checks no command of the lead agent (see [The Bash hook](briefs-and-reviews.md#the-bash-hook)).
   - `container-kill` (`PreToolUse`, `Bash`) runs `<state>/tools/container-kill-hook.mjs`, which refuses a kill by name that matches the main process of the container.
   - `dispatched` (`PostToolUse`, `Agent`) runs `flow-hook.mjs`, which writes the agent id in the work event `dispatched`.
   - `returned` (`SubagentStop`) runs `subagent-stop-hook.mjs`, which writes the work event `returned`.
   - `reap` (`SubagentStop`) runs `<state>/subagent-reap-hook.mjs`, which kills the background shells that the subagent leaves running.
   - `slots` (`Stop`) runs `lead-slot-hook.mjs`, which blocks a stop of the lead session while a due item is overdue or an implementation slot is free (see [The scripts](scripts.md#the-scripts)).
   - `clock` (`UserPromptSubmit`) runs `<state>/clock-hook.mjs`, which gives the true UTC time at the start of each turn.

   The `SubagentStop` field `agent_id` is not verified. The `SubagentStop` field `tool_use_id` is not verified. After the settings change, run one dispatch and read the file `work/events-<UTC date>.jsonl`. The `returned` line must have the agent id of the agent. If the field has another name, the hook writes no event. It logs the fault in `control/hook-errors.log`.

3. **Start the lead session** with the command of [The start](#the-start). A session that runs does not get the agents: `--agents` is an argument of the start command. A change of an agent file thus needs the copy of step 1 and a new start.
4. **Make sure that the hook works.** After the first dispatch, the lead agent has a line `rules added for the role <role>: ...`, and the file `<state>/control/hook-errors.log` does not exist or has no new line.

**The way back.** `node <state>/flow-main/nodejs/wishem/docs/flow-scripts/control.mjs switch hook-off on --by owner` makes the hook do nothing at once, with no restart. `switch hook-off off` turns it on again. To stop each dispatch, use `switch hold on`. While the hook is off, the lead agent gives the rules of the owner in each brief (see [The rules of the owner in a brief](briefs-and-reviews.md#the-rules-of-the-owner-in-a-brief)).

### How to add a rule

1. Add a row to `flow-scripts/hook-rules.json`, with `id`, `event`, `script`, `timeout`, and, when the event has a key field, `match` (see [The hook dispatcher](briefs-and-reviews.md#the-hook-dispatcher)). Add the same row to the list of rows in `flow-scripts/hook-dispatch.test.mjs`.
2. Merge the change.
3. Refresh `flow-main` (step 1 above). The next call of the event runs the rule. A session that runs needs no new start.

A rule for an event that has no settings entry also needs one settings entry of the dispatcher and one new start of the lead session.

### The move to the dispatcher

Do these steps one time, for a `lead-settings.json` whose `hooks` do not run `hook-dispatch.mjs`.

1. Merge the change that holds the dispatcher. Refresh `flow-main` (step 1 above).
2. The owner or the concierge copies `<state>/lead-settings.json` to `<state>/lead-settings.json.bak-2102`, and replaces its object `hooks` with the seven entries of step 2 above. `model`, `autoCompactWindow`, and `env` stay.
3. Start the lead session again one time, with the drain of [lead-handover](lead-handover.md). After the start, the context has the resume text. The rows `bash-rules`, `control-write`, and `send-message` are then active: the first subagent `Bash` call runs `bash-rules`, the first `Write` runs `control-write`, and the first `SendMessage` runs `send-message`. After these three calls, make sure that `<state>/hook-faults.csv` has no new `hook-dispatch` row, and that `<state>/control/hook-errors.log` has no new `hook-dispatch` line.

**Rollback.** Copy `lead-settings.json.bak-2102` back to `lead-settings.json`, and start the lead session again. To turn off one rule with no new start, remove its row, merge the change, and refresh `flow-main`.

## The first steps of the lead agent

1. Read `<state>/main/autonomous-flow.md`, then [subagents](subagents.md), [briefs-and-reviews](briefs-and-reviews.md), and [rulings](rulings.md).
2. Start `resource-log.mjs` and `work-state.mjs watch` in the background (each when it does not run), and run `state.mjs`. The dispatch hook starts `resource-log.mjs` again when the logger of the state folder does not run, and gives the line `RESOURCE LOG started again`. When `state.mjs` prints `RESOURCE LOG STALE <minutes>`, the log is old: read `resource-log.out` for the reason of the last stop.
3. Do the open steps of the block "Lead now" of the lead sheet.
4. At each session start (new session, resume, and compact), create the cron. A cron of a session ends with the session.
   - A heartbeat cron each hour. The due item `pace-check` measures the token pace each hour. It reads the mail and runs `due.mjs lines`. It does each item in the words of its file, except an item whose file says `For the concierge only`. It then runs `due.mjs done <id>` for each item that it did. For the item `board-sync`, it gives `--step2 <text>` with the result of step 2 of the item. Then it corrects each row of the lead sheet that is not true. For an agent that is not running, it follows the step "The agents of an earlier session" in [`autonomous-flow.md`](../autonomous-flow.md). Then it counts the running agents with `ListAgents`, and dispatches into each free slot under the caps and the pace, with `dispatch-check.mjs` first. It gives each brief the line `Check:`, and the dispatch hook runs `dispatch-check.mjs` with that line.
5. End a turn only when a cron, a `ScheduleWakeup`, or a running background job will wake the lead.
