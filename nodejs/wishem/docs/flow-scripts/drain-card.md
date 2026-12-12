# Drain card

You are the outgoing lead. A new lead takes over. Your agents finish their work. You hand over each result.

Rules:

- Start no agent.
- Do not read or ack mail to `lead`.
- Do no due item.
- Do not write the lead sheet.
- Run no `land.mjs` and no `dispatch-check.mjs`.

Do now:

1. Delete the heartbeat cron. Make one cron of 30 minutes that runs `node <flow-scripts>/control.mjs drain status`.
2. At each agent return, send one `handover` mail. Take no next step.
3. Read the state in the output of the cron:
   - `done` (shown at the second status with no agent): send `Result: drain done` (one `handover` mail), send one notice to the concierge, delete the cron, end the turn.
   - `past-limit`: send one notice to the concierge. Stop no agent.
   - `STOP NOW`: stop each agent. Send `Result: stopped` for each.
   - `no drain` (the new lead ended the drain): send `Result: drain done` (one `handover` mail) if you did not send it, send one notice to the concierge, delete the cron, end the turn.

Handover mail:

```
node <flow-scripts>/mail.mjs send --from outgoing --to lead --kind handover "Agent: <role> <id> #<issue>
Result: <what the agent did>
Report: <path of the report>
Change: <branch, pull request>
Next: <the next step>"
```

The notice: `node <flow-scripts>/mail.mjs send --from outgoing --to concierge --kind notice "<text>"`.
