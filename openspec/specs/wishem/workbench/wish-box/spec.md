# wishem/workbench/wish-box Specification

## Purpose

Defines the wish box of the workbench page: where it is, what each wish carries, the working state and the stop, the conversation, the reply with its tags and assumptions, and the undo of a wish with its confirmation.

## Requirements

### Requirement: The page shows the wish dock

When the port of the page reads the part `agent`, the page SHALL show the region `Wishes` in the tab `Wishes` of the dock, below the main area, across the full width. The region SHALL hold the conversation, the button `Undo last wish`, and a prompt box with the name `Wish` and the placeholder `Describe a change to your game or to the workbench.` With no input port, the prompt box SHALL be disabled with the reason `Not connected`.

#### Scenario: A workbench with a product

- **WHEN** a person opens the workbench page of a workbench with a product, and no wish was sent in the run
- **THEN** the region `Wishes` shows the line `No wishes yet. Type a wish below.`, the empty prompt box, and the disabled button `Undo last wish`

#### Scenario: A workbench with no product

- **WHEN** a person opens the workbench page of a workbench with no product
- **THEN** the page shows the region `Wishes`

#### Scenario: The tab Problems is selected

- **WHEN** a wish runs, and the person selects the tab `Problems`, and then the tab `Wishes`
- **THEN** the region `Wishes` shows the working state and the same turns, and the prompt box keeps its text

### Requirement: A wish carries its text, its place, the selection, and the last turns

Enter in the prompt box SHALL send one `agent/wish` with a new wish ID (`wish-` and a new UUID in lowercase), the text, the place `{ "kind": "wish-box" }`, the selection, and the last turns of the part `agent` (see `wishem/agent/wish-list`). The selection SHALL be `<target>:<entity ID>` of the entity that the product panel selects, with the target `product` or `workbench` of its model, or an empty list. The selection SHALL be empty when no product panel is on the page.

#### Scenario: A first wish with a selected entity

- **WHEN** the product panel selects the entity `e_7b1c2d3e-4f50-4a61-8b72-9c83d4e5f607` of the product, and the designer types `make the color fill flicker` and presses Enter
- **THEN** the hub gets `agent/wish` with that text, the place `{ "kind": "wish-box" }`, the selection `["product:e_7b1c2d3e-4f50-4a61-8b72-9c83d4e5f607"]`, and no turn

#### Scenario: The product panel leaves

- **WHEN** the product panel selects an entity, and the part `product` then goes away, so the page has no product panel, and the designer sends a wish
- **THEN** the selection of the wish is empty

#### Scenario: A second wish

- **WHEN** the first wish ended with the status `done`, and the designer sends `now slower` with no selection
- **THEN** the turns of the second wish hold one turn with the text of the first wish and its reply, and the selection is empty

### Requirement: The dock has a maximum height

With no set height, the region `Wishes` SHALL have a maximum height from one design token. With a set height, the region SHALL take that height. The conversation SHALL scroll inside the region. An open undo check SHALL replace the conversation, and its items SHALL scroll, with the title, `Cancel`, and `Undo all` in view. At 1280 by 720 pixels with no set height, the region SHALL take at most 50 percent of the height, and the product panel and the stage SHALL stay in view.

#### Scenario: A long conversation at 1280 by 720

- **WHEN** the dock has no set height, the conversation holds more turns than fit, and the undo check names 30 items
- **THEN** the region `Wishes` is at most 360 pixels high, the check shows its title, `Cancel`, and `Undo all` in full, the list of the check scrolls, the conversation is hidden, and the product panel and the stage are in the viewport

#### Scenario: A set height

- **WHEN** the person sets the height of the dock to 200 pixels with the handle `Dock height`, and the conversation holds more turns than fit
- **THEN** the dock is 200 pixels high, and the conversation scrolls inside it

### Requirement: A refused wish keeps its text

When the hub refuses `agent/wish`, the wish box SHALL show `Not sent.` and the problem below the prompt box, and the prompt box SHALL keep the text.

#### Scenario: A refusal of the hub

- **WHEN** the hub refuses the wish with the problem `The text of a wish has more than 20000 characters.`
- **THEN** the wish box shows `Not sent. The text of a wish has more than 20000 characters.`, and the prompt box keeps the text

### Requirement: A send locks the prompt box at once

From the press of Enter until the part `agent` shows the wish as an entry, or until the hub refuses the wish, the prompt box SHALL be in its working state. A second press of Enter in that time SHALL send no input. When the hub refuses the wish, the prompt box SHALL be unlocked with the text of the refused wish and no mark of a sent wish, so a later wish of a different page does not empty it.

#### Scenario: Two presses of Enter

- **WHEN** the designer presses Enter two times before the part shows the wish
- **THEN** the hub gets one `agent/wish`, and the page shows no line `Not sent.`

#### Scenario: A refused wish and a later wish of a different page

- **WHEN** the hub refuses a wish, the prompt box keeps its text, and a wish of a different page then runs and ends
- **THEN** the prompt box still holds the text of the refused wish

### Requirement: The working state shows the tool calls while they occur

While the last wish of the part has the status `running` or `stopping`, the prompt box SHALL be in its working state with `Stop`, and the turn of the wish SHALL show the name of each tool call of the entry, in the order of the calls, when its report comes. Before the first call, the turn SHALL show `Starting the agent.`

#### Scenario: A wish that waits after a write

- **WHEN** the agent of a wish calls `query` and `writeScript`, and then waits
- **THEN** the turn shows `query` and `writeScript` in that order, and the prompt box shows `Stop`

#### Scenario: A wish of a different page runs

- **WHEN** a different page sent a wish that runs
- **THEN** the prompt box of this page is in its working state with `Stop`, and keeps its draft

### Requirement: Stop stops the wish and keeps its changes

`Stop` SHALL send `agent/stop` with the wish ID of the running wish. When the entry has the status `stopped`, the turn SHALL show the badge `Stopped` and the line of the changes that stay: `No change was made.`, `1 change stays. Undo removes it.`, or `<n> changes stay. Undo removes them.` A problem of the entry SHALL show below that line.

#### Scenario: A stop after one write

- **WHEN** a wish wrote `Count.ts` and waits, and the designer presses `Stop`
- **THEN** the turn shows `Stopped` and `1 change stays. Undo removes it.`, `Count.ts` keeps the write, and the prompt box is not locked

### Requirement: The reply shows the tagged changes and the assumptions

For an entry with an answer, the turn SHALL show the text of the answer, each change with the badge `game` (target `product`) or `workbench` (target `workbench`) and its text, and, when the answer has assumptions, the label `Assumptions` and each assumption.

#### Scenario: A reply with a tag and an assumption

- **WHEN** the answer has the text `The color fill flickers.`, the change `{ "target": "product", "text": "The script Color picks a warm color two times a second." }`, and the assumption `Two times a second.`
- **THEN** the turn shows the text, the badge `game` with the text of the change, and `Assumptions` with `Two times a second.`

### Requirement: A reply with no answer says that it has no tags

For an entry with changes, a reply, and no answer, the turn SHALL show the reply text and the line `The agent did not tag its changes.`

#### Scenario: The agent did not call reply

- **WHEN** a wish made 2 changes, and the agent gave the reply `Done.` and did not call `reply`
- **THEN** the turn shows `Done.` and `The agent did not tag its changes.`

### Requirement: The text of the agent shows as formatted text, and other texts show as plain text

The wish box SHALL show the reply, the text of the answer, each change, and each assumption as Markdown. It SHALL show paragraphs, emphasis, strong text, inline code, code blocks, lists (also nested), block quotes, rules, and links. It SHALL show a heading at the body scale. It SHALL show a table as text. The wish box SHALL show the text of each wish and each problem as plain text.

The text of the agent is not trusted. The wish box SHALL NOT make an element from HTML in it, and it SHALL NOT run a script from it. HTML SHALL show as text. A link with the scheme `http` or `https` SHALL open in a new tab with `rel="noopener noreferrer"`. A link with a different scheme, or with no scheme, SHALL show as its text with no link element. An image SHALL NOT load, and it SHALL show as its alt text. A code line that is wider than its block SHALL scroll inside the block.

#### Scenario: A reply with Markdown

- **WHEN** the reply is `The **Board** view changed:\n\n- one\n- two`
- **THEN** the turn shows `Board` as strong text and a list with two items, and it shows none of the marks `**` or `- `

#### Scenario: A reply with HTML

- **WHEN** the reply is `<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="https://example.com">link</a>`
- **THEN** the turn shows the HTML with each character as text and `bold` as strong text, the region `Wishes` holds no `img`, `script`, `a`, or `b` element, and `window.injected` has no value

#### Scenario: A link and an image in a reply

- **WHEN** the reply has the link `[a](https://example.com)`, the link `[b](javascript:alert(1))`, and the image `![c](https://example.com/c.png)`
- **THEN** the turn shows one link with the `href` `https://example.com`, `target="_blank"`, and `rel="noopener noreferrer"`, shows `b` as text with no link element, and shows `c` as text with no `img` element

#### Scenario: A reply that is not complete

- **WHEN** the reply holds a code fence that has no end
- **THEN** the turn shows the text of the fence as a code block and shows no error

### Requirement: A failed wish shows its problem

For an entry with the status `failed`, the turn SHALL show a danger callout with the title `The wish failed` and the text of the problem, and the line of the changes that stay when the entry has changes.

#### Scenario: The Claude command is not installed

- **WHEN** the entry has the status `failed` and the problem `not-installed`
- **THEN** the turn shows `The wish failed` and `The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.`

### Requirement: The conversation shows each wish of the run

The conversation SHALL show one turn for each entry of the part `agent`, in the order of the part, with the newest at the end. When a turn is added or changes, the conversation SHALL scroll to the newest turn. The conversation SHALL last for the run of the workbench: a reload of the page shows the same turns, and a new start of the workbench starts with no turn.

#### Scenario: A reload of the page

- **WHEN** two wishes ended, and the designer reloads the page
- **THEN** the conversation shows the two turns in the same order

#### Scenario: An undo with a later wish that made no change

- **WHEN** a wish with changes is followed by a wish with no change, and the designer presses `Undo last wish`
- **THEN** the conversation shows both turns in the same order, and only the first turn shows `Undone`

### Requirement: Undo last wish undoes the last wish that has changes

`Undo last wish` SHALL send `agent/undo` with the wish ID of the last entry that has changes and no undo, and with no `includeLater`. It SHALL be enabled only when such an entry exists, no wish runs, and no undo is pending. From the press until the result, the button SHALL show its loading state, and a second press SHALL send no input. After the undo, the turn of the wish SHALL show the badge `Undone`.

#### Scenario: An undo of a stopped wish

- **WHEN** a stopped wish wrote `Count.ts`, and the designer presses `Undo last wish`
- **THEN** `Count.ts` has its first bytes, and the turn shows `Stopped` and `Undone`

#### Scenario: A second press

- **WHEN** the designer presses `Undo last wish` two times before the part shows the undo
- **THEN** the hub gets one `agent/undo`, and the page shows no line `Not undone.`

#### Scenario: An undo of a wish with three changes

- **WHEN** a wish set a field, wrote `Count.ts`, and added the script `Hold`, and the designer presses `Undo last wish`
- **THEN** the field has its first value, `Count.ts` has its first bytes, `Hold.ts` does not exist, and the turn shows `Undone`

### Requirement: The undo names the later changes and asks first

When the undo is refused with later changes, the wish box SHALL show the undo check: the title `The undo also removes later changes`, each item of the list, the note of the copies, and the buttons `Undo all` and `Cancel`. The list SHALL show each item one time. `Undo all` SHALL send `agent/undo` with the wish ID of the refused undo and `includeLater` equal to the `seq` numbers of the refusal. `Cancel` SHALL close the check and send nothing.

#### Scenario: A hand edit after the wish

- **WHEN** a wish wrote `Count.ts`, a person edits `Count.ts` by hand, and the designer presses `Undo last wish`
- **THEN** the undo check names `product: scripts/Count.ts` and says `A copy of each code file stays in .wishem/replaced/.`, and no file changes

#### Scenario: Undo all

- **WHEN** the undo check names the hand edit, and the designer presses `Undo all`
- **THEN** `Count.ts` has its first bytes, the file of the hand edit is in `.wishem/replaced/` (the code storage moves a file that it overwrites), the check closes, and the turn shows `Undone`

#### Scenario: A second hand edit before Undo all

- **WHEN** the undo check names one hand edit, a person makes a second hand edit of the same file, and the designer presses `Undo all`
- **THEN** no file changes, and the undo check names `product: scripts/Count.ts` one time with the `seq` numbers of both edits; after a second `Undo all`, `.wishem/replaced/` holds the second hand edit only, because the person overwrote the first

#### Scenario: Cancel

- **WHEN** the undo check is open, and the designer presses `Cancel`
- **THEN** the check closes, and no input is sent

### Requirement: The undo check closes when its wish is not the target

The page SHALL close the undo check, and drop its `seq` numbers, when a wish starts, or when the last entry that has changes and no undo is not the wish of the refused undo.

#### Scenario: A new wish while the check is open

- **WHEN** the undo check is open, a wish starts (from this page or a different page), and the wish ends with changes
- **THEN** the check closed when the wish started, and `Undo last wish` targets the new wish only after a new press

#### Scenario: A different wish becomes the target

- **WHEN** the undo check is open, and a different page undoes the wish of the check
- **THEN** the check closes, and the page sends no input

### Requirement: An undo that cannot be done shows its problem

When the undo is refused with no later change, or the hub refuses the input, the wish box SHALL show `Not undone.` and the problem below the button.

#### Scenario: A record that lost the start

- **WHEN** the undo is refused with `The record no longer holds the start of the wish, so the wish cannot be undone.`
- **THEN** the wish box shows `Not undone. The record no longer holds the start of the wish, so the wish cannot be undone.`

### Requirement: The wish dock with a keyboard

The region `Wishes` SHALL come after the main area in the focus order. Tab SHALL go to `Undo last wish`, then to the conversation (while the undo check is open, the scrolling list of the check takes its place), then to the text of the prompt box and its button. When the undo check opens, focus SHALL move to `Cancel`, and when it closes, focus SHALL return to `Undo last wish`, or to the text of the prompt box when that button is disabled. A check that shows at the first draw SHALL NOT take focus.

#### Scenario: Tab through the dock

- **WHEN** a person presses Tab from the last control of the main area, with no undo check
- **THEN** focus goes to `Undo last wish`, then to the conversation, then to the text of the prompt box

#### Scenario: A check that closes after the undo

- **WHEN** the undo check is open, the designer presses `Undo all`, the undo is done, and no entry has changes and no undo
- **THEN** the check closes, and focus is in the text of the prompt box

### Requirement: The turn shows a waiting package request

While a request of a wish waits, its turn SHALL show the package request below the tool calls and the badge `Waiting for you` (warning) in its header. The request SHALL show the range that goes into `package.json`. **Allow** SHALL send `agent/approve` with `allow`, and **Deny** with `deny`. While the answer is in flight, both buttons SHALL be disabled. With no link, they SHALL be disabled with the reason `Not connected`.

#### Scenario: Allow

- **WHEN** the agent asks for `noise` `^1.0.0` on the product, and the designer selects **Allow**
- **THEN** the page sends `agent/approve` with the wish ID, the `seq` of the request, and `allow`, and the request leaves the turn when the part has the status `allowed`

### Requirement: An undo removes the request lines of the wish

After an undo of a wish, the turn of that wish SHALL show no request line, because the undo removes `agent/ask` and `agent/approve` of the wish.

#### Scenario: Undo of a wish with an allowed package

- **WHEN** the designer allowed `typed` for a wish, and then selects **Undo last wish**
- **THEN** the turn of the wish shows no `Allowed: typed 1.0.0 (product).` line

### Requirement: The turn shows each answered request

For each request that does not wait, the turn SHALL show one line in `text-small` `fg-muted`: `Allowed: <name> <version> (<side>).`, `Denied: <name> <version> (<side>).`, `No answer in 10 minutes: <name> <version> (<side>).`, or `Not answered: <name> <version> (<side>).` for `stopped`.

#### Scenario: A denied request

- **WHEN** the designer denied `with-script` 1.0.0 for the product, and the wish ended
- **THEN** the turn shows `Denied: with-script 1.0.0 (product).` and no **Allow**

### Requirement: An answer that the part refuses shows its problem

When the part refuses `agent/approve`, the request SHALL show `Not answered. <problem>` in `text-small` `text-danger-text`, and the buttons SHALL be enabled again while the request waits.

#### Scenario: Two pages answer

- **WHEN** a second page denied the request first, and this page then selects **Allow**
- **THEN** the request leaves the turn of this page, and the line of the turn is `Denied: <name> <version> (<side>).`

### Requirement: The package request with a keyboard

The package request SHALL NOT move focus when it shows. **Allow** SHALL come before **Deny** in the tab order. After an answer, focus SHALL move to the prompt box when it was on a button of the request.

#### Scenario: Keyboard answer

- **WHEN** a request shows, and the designer presses Tab to **Allow** and presses Enter
- **THEN** the page sends `allow`, and focus is on the prompt box when the request leaves

### Requirement: A waiting question shows that Wishem waits

While a running wish has a package request that waits, the prompt box SHALL show `Wishem waits for your answer` with no spinner, and not `Wishem is working`. The tab `Wishes` of the dock SHALL show the badge `Question waits`, also when the dock is folded or shows a different tab. The title of the browser tab SHALL start with `Question waits - `. Each of the three signals SHALL end when no request waits.

#### Scenario: A folded dock

- **WHEN** a package request waits and the dock is folded
- **THEN** the tab `Wishes` shows `Question waits`, and the title of the browser tab starts with `Question waits - `

### Requirement: The wish box shows a run request

A waiting run request SHALL show the warning card with the title `Run <stage> of <file>?`, the text `This stage costs money.`, the text `The price is about $<price>.` when the price is not `null`, and the buttons `Allow` and `Deny`. An answered run request SHALL show the line `<answer>: run <stage> of <file>.` with the answer texts of a package request.

#### Scenario: A run request with a price

- **WHEN** a run request of `Generate` of `assets/ship.png` with the price 0.02 waits
- **THEN** the card has the title `Run Generate of assets/ship.png?` and the text `This stage costs money. The price is about $0.02.`
