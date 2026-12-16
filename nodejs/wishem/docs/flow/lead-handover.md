# The handover of the lead

This file describes how one lead session gives its work to a new lead session with no stop of the work. The two sessions run for a time. This period is a drain.

## When to use a handover

Use a handover to start a lead session with new settings, while the running agents finish their work. Do not use it to stop the work. To stop one lead and start it again, follow [starting-the-lead](starting-the-lead.md).

## The terms

- **Drain:** the period in which two lead sessions run.
- **Outgoing lead:** the session that the drain file names. It starts no work.
- **New lead:** the lead session that the drain file does not name. It is the one lead for the sheet, the mail, the due items, and each dispatch.
- **Drain file:** `<state>/control/drain.json`. It holds `session`, `since`, `until`, `by`, and optional `cardGiven`, `stop`, and `emptySince`. `drain status` sets `emptySince` at the first status with no agent and no land run, and clears it at the first status with one.

The hooks read the drain file at each call. The rules of a drain apply only in the states `active` and `past-limit`. In the states `done` and `dead`, and with no drain file, each hook acts as with no drain. After `drain end`, the hooks keep the rules for the main thread of the outgoing session while its process lives: its Stop hook gives no dispatch prompt, `flow-hook` refuses its `Agent` calls, and the guard refuses its writes.

## The steps of the owner

1. Make sure that `<state>/flow-main` has the files of this change (see [the copy](starting-the-lead.md#the-dispatch-hook-and-the-custom-agents)).
2. Make sure that the settings entry of the guard exists (see [The settings entry](#the-settings-entry)).
3. Run `node <flow-main>/nodejs/wishem/docs/flow-scripts/control.mjs drain start --by owner`. Or tell the concierge "hand over the lead". The command takes the session of the last lead dispatch. Add `--hours <1-24>` to change the limit of 4 hours. Add `--session <id>` to name a session.
4. In a second terminal, start the new lead with the command of [starting-the-lead](starting-the-lead.md). Step 1 of that file permits the session of the drain file.
5. Wait for the mail and the notice of the outgoing lead. When `drain status` prints `done`, close the terminal of the outgoing lead.

To stop the outgoing agents early, run `control.mjs drain end --by owner --now`. The command sets the stop signal and keeps the file. The outgoing lead stops each agent and sends one `handover` mail with `Result: stopped` for each. Then the new lead runs `drain end`.

### The settings entry

The entry of the guard goes in `~/.claude/settings.json`, under `hooks.PreToolUse`:

```json
{
  "matcher": "Bash|Edit|Write|MultiEdit|NotebookEdit",
  "hooks": [
    {
      "type": "command",
      "command": "node /workspace/.agent/wishem/flow-main/nodejs/wishem/docs/flow-scripts/drain-guard.mjs",
      "timeout": 5
    }
  ]
}
```

The guard gives no output and exit code 0 in each other session, with no drain (except the outgoing session after `drain end` while its process lives), and on each fault.

## The rollback

- Before the first dispatch of the new lead: stop the new lead, then run `control.mjs drain cancel --by owner`. The outgoing lead is the lead again at its next stop.
- Tell the outgoing lead to delete its 30-minute `drain status` cron and make its heartbeat cron again. The drain card deletes the heartbeat cron, and `drain cancel` does not restore it.
- To turn off the dispatch rules: `control.mjs switch hook-off on --by owner`.
- To turn off the guard: remove the settings entry.

## The steps of the new lead

1. Run `control.mjs drain status`. Read the state, each agent, and each land run. The issues of these agents and land runs are owned issues.
2. Do not dispatch for an owned issue. The dispatch hook refuses it. Do not remove the worktree of an owned issue.
3. The hook adds the agents of the outgoing lead to the counts of your `Check:` line. Give the counts that `ListAgents` shows.
4. For each `handover` mail: update the sheet row, then ack the mail. Do the next step of the mail (gate, review, fix, land).
5. At the mail `Result: drain done`, or at the state `done`: run `control.mjs drain end --by lead`. The command refuses while an agent or a land run lives. Wait, or follow the owner for `--now`.
6. After `drain end`, check that the resource logger and `work-state.mjs watch` run. The outgoing process can stop them. The dispatch hook starts the logger again at a dispatch. Start `work-state.mjs watch` if it does not run.
7. When `drain status` prints `dead`, the agents of the outgoing lead are dead. Follow the step "The agents of an earlier session" of [autonomous-flow](../autonomous-flow.md) for each open issue of that session. Then run `drain end`.

## The drain card

The outgoing lead gets the card in [`flow-scripts/drain-card.md`](../flow-scripts/drain-card.md). It gets the card at its first stop after `drain start`, and after a compact.

## The faults

| Fault                                          | Result                                                                                                                                                                                                                                                           | Action                                                                |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| The outgoing process ends early                | `drain status` prints `dead`. Its claims release as `other session`.                                                                                                                                                                                             | Step 7 of the new lead, then `drain end`.                             |
| The outgoing session is resumed                | Its process ended. The resume text is "Your agents are dead. Send one handover mail. Stop."                                                                                                                                                                      | Send one `handover` mail for each lost agent. Stop.                   |
| The new lead ends                              | The drain file and the mail stay.                                                                                                                                                                                                                                | Start the new lead again with the same command.                       |
| The drain file is stale or has a wrong session | A session with no agent and no land run, and a transcript idle for 20 minutes or an `emptySince` older than 20 minutes, is `done`. The cron of the outgoing lead reaches `done` at its second status. A lead that a drain rule refuses by error gets the reason. | Send mail to the concierge. Run `drain cancel`.                       |
| No process record of the session               | `drain start` refuses.                                                                                                                                                                                                                                           | Make one dispatch after the refresh of `flow-main`, then start again. |
| `drain.json` is not valid JSON                 | `flow-hook` logs it and applies no rule. `drain status` exits 1.                                                                                                                                                                                                 | `drain cancel`, then `drain start`.                                   |
| `--now` and no reaction                        | `STOP NOW` stays.                                                                                                                                                                                                                                                | The owner closes the terminal. The state is then `dead`.              |
| The time limit passes                          | `drain status` prints `past-limit`. The outgoing lead sends one notice.                                                                                                                                                                                          | The outgoing lead stops no agent. Wait, or use `--now`.               |
