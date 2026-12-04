# Design record

Text that no implementer needs: the alternatives, the check against "When to ask the owner", and the reconciliation with #876.

## Decisions that a user sees

Each decision was checked against the three conditions of "When to ask the owner" (`nodejs/wishem/docs/autonomous-flow.md`). None meets condition 3 (very difficult to change later), so the lead decides each one.

- **Question 4 of #870 (the size of the context).** The last 6 ended wishes, each text cut at 2000 characters. A change is one constant (`TURN_COUNT`, `TURN_TEXT_LIMIT`).
- **The tags come from the tool `reply`.** The tool checks each target against the record. A reply with no call shows `The agent did not tag its changes.`
- **The conversation lasts for the run.** As the record, the undo, and the part `agent` do. A store of the conversation on the disk can come later with no change to the page.
- **The dock at the bottom.** Options considered: (A) a dock at the bottom, full width (chosen); (B) a third column at the right on a wide page; (C) the wish box in the aside `Run`, under the stage. B leaves too little width at 1200 px for the product panel and the stage of 672 px. C mixes the wishes with the controls of the product construct, and a long reply pushes the stage out of view. A layout is easy to change.
- **The undo asks first.** The undo check names the later changes (the comment of 2026-12-01 on #877, R12). `Undo all` confirms them.
- **The selection.** The entity that the product panel selects, as `<target>:<ID>`.
- **Tool names in the working state.** The names of the tools, as the agent calls them (`query`, `writeScript`), not words for the designer. A later change can map them to words.

## Alternatives

- **The tags from the reply text** (a line form such as `- [game] ...`, parsed by the page). Rejected: the model writes free text; a parse fails without a sign, and a tag in the text is not checked against the record.
- **The tags only from the record** (the targets of the inputs of the wish, with no text from the agent). Rejected as the only source: it gives no text for each change and no assumption (R16). It stays as the check of `reply`.
- **The answer as an input of the hub** (`agent/answer` from the tool server). Rejected: only `agent-runner` reports (#876), and the answer belongs to the end report.
- **The turns built by the agent subsystem** from the part, with no `turns` in the payload. Rejected: the payload of #876 carries the turns, so the record holds the prompt of each wish. `lastTurns` is in `./wishes`, so the panel of #878 uses the same rule.
- **A typed selection** (`{ target, id }[]`). Rejected for now: it changes the payload and `wishPrompt` of #876. The form `<target>:<ID>` is a string, and the guide gives it.
- **Markdown in a reply.** Rejected: a Markdown library makes links and markup from text of the model. Plain text with line breaks is safe.
- **A stored conversation** (a file of the workbench model). Rejected for this change: see above.

## Reconciliation with #876

- D7 of #876 (`wishPrompt`) gives the context lines. This change fills them from the page. No change to `wishPrompt`.
- The deferred Minor T1-M2 of #876 (no cap of `used`) and T1-M3 are not touched.
- The deferred Minor T3-M3 (`pending` named as an error in the spec of the adapter) is not touched.
- The spec of #876 "One wish runs at a time" gives the refusal that a second page gets. The page shows the working state from the part, so a page of the same run rarely sends a second wish.
- The step "make me an iron ring sprite" moved from the test guide of #901 to this change (comment of 2026-12-03 on #877): step 9 (automated with the calls of `asset-calls.json`) and step 10 (the real model, owner only).

## Reason for the size of the turns

The turns go to the standard input of `claude -p` for each wish. 6 turns of at most 4000 characters are at most about 24000 characters, and the agent reads the model again with `query`. The hub caps the same limits, so a link client cannot send more (D3). The constants `TURN_COUNT` and `TURN_TEXT_LIMIT` are one place to change.

## Risks

- A model ignores `reply`: the fallback line makes it visible, and the guide example and the system prompt ask for it.
- A turn text is cut: the agent loses the end of a long reply, and it can read the model again.
- The tags of `reply` are checked by target, not by each change: a wrong text of a change with a right target passes. Only the agent knows what each change means.
- The field `wish` of `agent/undo` is optional in the hub, so the clients of #876 stay valid. The page always sends it.

## Rule R16

This change implements R16 (the agent states the assumptions). R16 keeps the status **Proposed**: only the owner changes the status of a rule. The blueprint text is in `concepts.md` ("The wish box", Task 6).

## Open work in the same files

- #970 (branch `970-product-packages`, apply running) changes `nodejs/wishem/CLAUDE.md`, `designer-guide.md`, and `concepts.md`. This change changes them too. The second change to merge rebases and keeps both texts. No other file is in both changes.
- #911 (deferred, PR #961): no shared file.

## Issues of the same files

- #1201 (two start guide tests fail under load): not fixed. A flake of those two is not a finding of this change.
- #1196, #1065: the undo check shows the texts of #876 for copies. The storage faults stay.
- #1063, #1039 (servers that a cut run leaves): not fixed here.
- #901 T6-M1 and #1015 F-M3 (`.e2e-*` folders left): the mode `--wish-box` removes its own folders when it stops.
