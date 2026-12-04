---
issue: https://github.com/twin-digital/opus/issues/877
milestone: https://github.com/twin-digital/opus/milestone/25
---

# Proposal

## Why

The workbench runs a wish through the agent subsystem and the Claude adapter (#876), but only a client of the link can send a wish. The designer has no place to type a wish, to see what the agent does, to stop it, to read its reply, or to undo it. This change adds the wish box to the shell of the workbench (#870, Result 1, 2, and 6).

## What Changes

- **The wish box.** A dock at the bottom of the workbench page with the conversation, the prompt box of W1 (#497), and the button `Undo`. Enter sends the wish. One wish runs at a time.
- **The working state.** While a wish runs, the prompt box is locked with `Stop`, and the turn of the wish shows each tool call of the agent when it occurs. `Stop` stops the wish. The changes that the wish made stay.
- **The reply (rule R16).** A new tool `reply` of the tool server takes the answer of the agent: a text, each change with its target, and each assumption. The tool checks the targets against the changes of the wish in the record. The wish box shows each change with the tag `game` (target `product`) or `workbench`, and the list of assumptions. A reply with no call of `reply` shows its text and the line that the agent did not tag its changes. Each text of the model shows as plain text, never as HTML.
- **The conversation.** The part `agent` keeps the wishes of the run. The wish box shows them. Each new wish carries the last turns, the selection of the product panel, and the place `wish-box`. Question 4 of #870 is decided: the last 6 ended wishes, with each text cut at 2000 characters.
- **Undo.** `Undo` undoes the last wish that has changes, also a stopped wish. When the undo also removes later changes of a person (a hand edit, a model change), the wish box names them and asks first (the reason of R12). The button `Undo all` of that check undoes the wish and the named changes.
- **Problems.** A wish that failed (no Claude command, not logged in, a usage limit, a guard stop) shows its problem text in its turn.
- **The style guide** shows each new component in each state, with screenshot and axe tests.

## Capabilities

### New Capabilities

- `wishem/workbench/wish-box`: The wish box of the workbench page: where it is, what a wish carries, the working state and `Stop`, the conversation, the reply with its tags and assumptions, the undo with its confirmation, and plain text for each text of the model.

### Modified Capabilities

- `wishem/agent/tool-server`: The new tool `reply` and its check against the record.
- `wishem/agent/wish-list`: The entry holds the answer of the agent. The function of the last turns. The hub caps the turns (6, 2000 characters each) and the selected IDs, and `agent/undo` names the wish.
- `wishem/agent/agent-subsystem`: The agent subsystem puts the answer of the session in the entry.
- `wishem/agent/claude-adapter`: Each line of a turn text after the first line is indented, so a line of a reply is not a line of the prompt.
- `wishem/agent/guide`: The system prompt and the topic `workbench-and-product` tell the agent to call `reply` after its last change, and give the form of the selection.
- `wishem/design-system/component-catalog`: The turn of a wish, the undo check, and the wish dock, each in the style guide.

## Impact

- `@thrashplay/wishem-agent` (private): the tool `reply`, `WishAnswer`, `WishSession.answer()`, `lastTurns`, the system prompt, and the guide topic.
- `@thrashplay/wishem-workbench-app` (private): the wish box, the selection of the product panel, the style guide, the e2e mode `--wish-box`, and the tests.
- `@thrashplay/wishem` (private): dependent.
- No new package, no new process, and no new relationship of the container level.
- Not in this change: the component type panel (#878), a wish while the product construct is paused (#870, question 2).
