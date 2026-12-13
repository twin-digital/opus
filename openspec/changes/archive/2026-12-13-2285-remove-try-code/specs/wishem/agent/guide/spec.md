## MODIFIED Requirements

### Requirement: The guide and the system prompt give the tools that write code

The topics `script-api`, `view-api`, and `sidecars` and the system prompt SHALL name `writeScript` and `writeView`, and SHALL say that a write checks the code first and writes nothing when the check finds a problem. The system prompt SHALL tell the agent to read the code before it writes it, and to keep each hand edit that the wish does not change. The topic `sidecars` SHALL say that a write always writes a prop map. No topic SHALL say that no tool writes code.

#### Scenario: The topics and the prompt

- **WHEN** an agent reads `script-api`, `view-api`, `sidecars`, and the system prompt
- **THEN** each one names `writeScript` and `writeView`, none of them says that no tool writes a script or a view, the system prompt has the rule to read the code first and keep each hand edit, and `script-api`, `view-api`, and the system prompt name `removeScript` and `removeView`

#### Scenario: The undo of a write

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says that a write is live, that one undo of the wish restores the code, that one undo of the wish brings back a script or a view that `removeScript` or `removeView` removed, and that a view of the installed workbench cannot be written or removed

## ADDED Requirements

### Requirement: The guide and the system prompt give the tools that remove code

The topics `script-api`, `view-api`, and `workbench-and-product` and the system prompt SHALL name `removeScript` and `removeView`. The topic `workbench-and-product` and the system prompt SHALL say that one undo of the wish brings back a script or a view that a removal removed.

#### Scenario: The names of the remove tools

- **WHEN** an agent reads `script-api`, `view-api`, `workbench-and-product`, and the system prompt
- **THEN** each one names `removeScript` and `removeView`

### Requirement: The system prompt gives the rule for code of a try

The system prompt SHALL hold this rule: "Try code with `checkScript`, `checkView`, and `playTest`. When you write a script or a view only for a try, remove it with `removeScript` or `removeView` before you call `reply`. The reply names only the files that stay."

#### Scenario: The rule of a try

- **WHEN** an agent reads the system prompt
- **THEN** the section "Rules" holds the rule of a try word for word, and the line of each of `removeScript` and `removeView` in the section "Your tools" says that the undo of the wish brings the files back
