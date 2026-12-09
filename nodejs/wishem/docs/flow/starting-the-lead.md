# How the owner starts the lead session

This file is for the owner. It gives the command that starts the lead session for the trial of a sonnet lead (see [rulings](rulings.md#the-trial)), the command that ends the trial, and the steps that turn on the dispatch hook and the custom agents.

## The start

1. Make sure that no other lead session runs: `pgrep -af 'claude .*lead-settings.json'` prints nothing.
2. Make sure that Node.js 26 is at the path of the command below: `/usr/local/share/nvm/versions/node/v26.13.1/bin/node --version` prints `v26.13.1`. The Dockerfile installs it there. Node.js 24 is not installed in the container. Before the rebuild of the container, the path is `/home/sean/.nvm/versions/node/v26.13.1/bin`.
3. Make sure that the pull request of #1376 is merged: the hook and the lead agent read the flow files of `origin/main`.
4. Make the copy of the flow scripts and of the agent files (see [The dispatch hook and the custom agents](#the-dispatch-hook-and-the-custom-agents), step 1).
5. Run these commands in a terminal of the devcontainer. The two `cp` commands put the settings and the hook of the trial in place. They are necessary one time only. The files of the opus lead stay as `lead-settings.json.bak-1207` and `resume-hook.mjs.bak-1207`.

   ```bash
   cp /workspace/.agent/wishem/lead-settings.json.trial-1207 /workspace/.agent/wishem/lead-settings.json
   cp /workspace/.agent/wishem/resume-hook.mjs.trial-1207 /workspace/.agent/wishem/resume-hook.mjs
   cd /workspace/opus
   AGENTS="$(node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/agents.mjs)" || exit 1
   PATH=/usr/local/share/nvm/versions/node/v26.13.1/bin:$PATH \
     claude --model claude-sonnet-5-5 \
       --settings /workspace/.agent/wishem/lead-settings.json \
       --name wishem-lead \
       --agents "$AGENTS" \
       "Continue as the Wishem lead agent."
   ```

6. The trial starts at this time. The lead agent records the start and the end in the lead sheet and on Process notes (#521).

Start a new session. Do not use `--resume` for the session of 2026-12-07: its context is from an opus session of about 150k tokens, and the lead sheet holds the state.

## What each part does

- **`cd /workspace/opus`.** The resume hook does its work only when the session starts in `/workspace/opus`.
- **`PATH=...v26.13.1/bin:$PATH`.** The session, its hooks, and each subagent then use Node.js 26, which the root `package.json` requires. `check-change.mjs` refuses a run on another major version.
- **`--model claude-sonnet-5-5`.** The model of the lead agent for the trial. `lead-settings.json` holds the same value in `model`, so a later `--resume` keeps it. The flag wins over the file. Each subagent gets its model from its Agent call, and `dispatch-check.mjs --role <role> --model <model>` checks the model that the lead agent names. A custom agent of a role holds its model. Give `model` on each other Agent call: a call with no model runs on the model of the settings, which is sonnet, and the dispatch hook refuses it.
- **`--settings /workspace/.agent/wishem/lead-settings.json`.** The file holds:
  - `model`: `claude-sonnet-5-5`.
  - `autoCompactWindow`: `200000`. A compact then occurs near 165k tokens. Reasons: the window fits the standard context of 200k tokens of sonnet, so the session does not need the 1M context. The first call after a compact has about 80k to 90k tokens, so one cycle has about 80k tokens of work. `tokens.md` shows that a window below about 150000 costs more than it saves. A smaller context also helps a sonnet model to follow the rules. The value for opus was 239000 (a compact near 200k). This value is an estimate: the lead agent runs `compact-stats.mjs --windows 150000,200000,250000` at the first retrospective of the trial, and tells the owner when another window saves more than 5 %.
  - A `SessionStart` hook with the matcher `startup|clear|compact|resume`. It runs `/workspace/.agent/wishem/resume-hook.mjs`. The hook copies the flow files of `origin/main` to `/workspace/.agent/wishem/main/`, records the compacts, and adds the resume steps and the lead sheet to the context.
  - A `PreCompact` hook with the matcher `auto`. It runs `/workspace/.agent/wishem/no-subagent-compact.mjs`, which stops the compact of a subagent.
- **`--name wishem-lead`.** The name of the session in the list of `--resume`.
- **`AGENTS="$(node .../agents.mjs)" || exit 1` and `--agents "$AGENTS"`.** The custom agents of the roles, as JSON (see [The custom agents of the roles](briefs-and-reviews.md#the-custom-agents-of-the-roles)). `agents.mjs` makes the JSON from the files of `flow/agents/`. The agents then exist only in the lead session and its subagents, and not in each session of the repository. When `agents.mjs` finds a fault, it prints the fault and no JSON, and `|| exit 1` stops the commands before the session starts (it also closes the terminal). Correct the fault and start again. Do not start the session with no custom agent while the dispatch hook is on: the hook then refuses each dispatch of a role of `AGENT_ROLES`.
- **The prompt.** The hook gives the steps. The prompt only starts the first turn.

The permission mode comes from `~/.claude/settings.json` (`bypassPermissions`). That file also holds `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`.

To continue the same session after a stop of the terminal, run the same command with `--resume <session id>` in place of the prompt.

## The dispatch hook and the custom agents

The dispatch hook (`flow-hook.mjs`) and the custom agents go together: the hook refuses a general-purpose dispatch with the role of a custom agent. See [The dispatch hook](briefs-and-reviews.md#the-dispatch-hook).

1. **Make the copy.** The main checkout is not always on `main`, so the hook and the start command use a copy of the files of `origin/main` in the state folder. Run these commands again after each flow change of these files that is merged, while the lead session does not run. The `rm` command removes the old copy, so that a file that `main` no longer has does not stay.

   ```bash
   mkdir -p /workspace/.agent/wishem/flow-main
   rm -rf /workspace/.agent/wishem/flow-main/nodejs
   git -C /workspace/opus fetch -q origin main
   git -C /workspace/opus archive origin/main nodejs/wishem/docs/flow-scripts nodejs/wishem/docs/flow/agents \
     | tar -x -C /workspace/.agent/wishem/flow-main
   node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/agents.mjs > /dev/null && echo "agents ok"
   ```

2. **Put the entry of the hook in the settings file.** The owner or the concierge adds this entry to the object `hooks` of `/workspace/.agent/wishem/lead-settings.json`. The lead agent does not change a settings file.

   ```json
   "PreToolUse": [
     {
       "matcher": "Agent",
       "hooks": [
         {
           "type": "command",
           "command": "node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/flow-hook.mjs",
           "timeout": 10
         }
       ]
     }
   ]
   ```

3. **Start the lead session** with the command of [The start](#the-start). A session that runs does not get the agents: `--agents` is an argument of the start command. A change of an agent file thus needs the copy of step 1 and a new start.
4. **Make sure that the hook works.** After the first dispatch, the lead agent has a line `rules added for the role <role>: ...`, and the file `/workspace/.agent/wishem/control/hook-errors.log` does not exist or has no new line.

**The way back.** `node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/control.mjs switch hook-off on --by owner` makes the hook do nothing at once, with no restart. `switch hook-off off` turns it on again. To stop each dispatch, use `switch hold on`. While the hook is off, the lead agent gives the rules of the owner in each brief (see [The rules of the owner in a brief](briefs-and-reviews.md#the-rules-of-the-owner-in-a-brief)).

## The first steps of the lead agent

1. Read `/workspace/.agent/wishem/main/autonomous-flow.md`, then [subagents](subagents.md), [briefs-and-reviews](briefs-and-reviews.md), and [rulings](rulings.md).
2. Write the line `TRIAL R1 start: <UTC time>, end: <start + 24 hours>` in the lead sheet and on Process notes.
3. Start `resource-log.mjs` in the background, and run `state.mjs`.
4. Do the open steps of the block "Lead now" of the lead sheet.

## The end of the trial

The lead agent reports the measures 24 hours after the start, in a Question issue (see [rulings](rulings.md#the-decision)).

- **To keep the sonnet lead:** answer the issue. Nothing else changes.
- **To go back to an opus lead:** stop the session, then run:

  ```bash
  cp /workspace/.agent/wishem/lead-settings.json.bak-1207 /workspace/.agent/wishem/lead-settings.json
  cp /workspace/.agent/wishem/resume-hook.mjs.bak-1207 /workspace/.agent/wishem/resume-hook.mjs
  cd /workspace/opus
  AGENTS="$(node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/agents.mjs)" || exit 1
  PATH=/usr/local/share/nvm/versions/node/v26.13.1/bin:$PATH \
    claude --model claude-opus-5-5 \
      --settings /workspace/.agent/wishem/lead-settings.json \
      --name wishem-lead \
      --agents "$AGENTS" \
      "Continue as the Wishem lead agent. The trial of the sonnet lead ended: go back as flow/rulings.md says."
  ```

  The backup holds `autoCompactWindow` 239000 and no `model`, so the flag `--model` is necessary.
