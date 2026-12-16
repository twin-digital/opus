# Spec Delta

## Purpose

Gives the data of the slots tab of the control page from the slot record of the work snapshot, so that the tab shows the same slots and counts as the dispatch check.

## ADDED Requirements

### Requirement: The groups come from the slot record

The slots tab data SHALL have four groups: the implementation slots, the Fable slots, the milestone slot, and the other agents. The held count and the cap of the first three groups SHALL be the values of the `slots` section of the work snapshot. The other agents SHALL be the top claims of the total that have no slot.

#### Scenario: A claim of the milestone slot

- **WHEN** the `slots` section has one claim in the kind `milestone`
- **THEN** the milestone group shows one row for that claim, and its held count is 1

#### Scenario: A delegation claim

- **WHEN** a claim with the slot `none` and no parent claim is in the total
- **THEN** the claim shows in the group of the other agents, and in no slot group

### Requirement: The rows come from the slot record only

Each row SHALL take its agent id, role, slot, issue, milestone, parent, and since time from the claim of the slot record. The issue title and the milestone title SHALL come from the GitHub data of the same snapshot. The agent id, role, slot, issue, milestone, parent, and since time SHALL not come from an agent description or from a scan of an agent log.

#### Scenario: An issue that the snapshot knows

- **WHEN** a claim has the issue 1836 and the snapshot has that issue with its title
- **THEN** the row shows 1836, the title, and the URL of the issue

#### Scenario: An issue that the snapshot does not know

- **WHEN** a claim has an issue that is not in the snapshot
- **THEN** the row shows the issue number and its URL with no title

### Requirement: A child claim shows under its parent

A claim whose parent is a claim of the record SHALL show as a child of the row of that parent. It SHALL not show as a row of its own. A claim whose parent is not a claim of the record SHALL show as a row of its own.

#### Scenario: The implementer of a sublead

- **WHEN** a sublead claim holds an implementation slot and an implementer claim has that sublead as its parent
- **THEN** the implementation group has one row for the sublead, and the implementer is its child

### Requirement: The rows have display numbers only

The rows of each group SHALL have the numbers 1 to n, in the order of the since time. The number SHALL exist only in the tab data. The slot record SHALL not store it.

#### Scenario: Two rows in one group

- **WHEN** a group has two claims with different since times
- **THEN** the older claim has the number 1, and the newer claim has the number 2

### Requirement: The status of a row

The status of a row SHALL be `unread` when the record gives the verdict `unread`. Otherwise it SHALL be `silent` when the agent log has no change for 20 minutes, and `running` in all other cases. The log facts SHALL come from the one liveness reader that the reconcile uses.

#### Scenario: A quiet agent

- **WHEN** the log of a live claim has its last change 25 minutes before now
- **THEN** the row has the status `silent`

### Requirement: The current tool call is an input

The current tool call ("now") of a row SHALL come from a function that the caller gives. A missing function, or a function that gives no value or fails, SHALL give a row with no current tool call.

#### Scenario: The caller gives no function

- **WHEN** the caller gives no function for the current tool call
- **THEN** each row has no current tool call, and the data has no error

### Requirement: The counts agree with the dispatch check

For the same events, limits, and log facts, the held count of each kind in the tab data SHALL be equal to the held count that `dispatch-check.mjs` gets from the slot record.

#### Scenario: Events with a released claim

- **WHEN** the events have three open claims and the log facts end one of them
- **THEN** the tab data and the dispatch check both count two held slots

### Requirement: A snapshot with no slot record

A snapshot with no `slots` section SHALL give tab data with no groups and the error `slots: not built`.

#### Scenario: An old snapshot

- **WHEN** the snapshot has no `slots` section
- **THEN** the tab data has the error `slots: not built` and no rows
