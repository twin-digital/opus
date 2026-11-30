# Spec Delta

## MODIFIED Requirements

### Requirement: The workbench construct loads a changed script again

The workbench script process SHALL watch the scripts folder with the rules of "A running product construct loads a changed script again" (`wishem/workbench/construct-manager`). A load that adds a version SHALL give one `update/reload` from the source `scripts`. A load that fails SHALL give one `update/reload-failed` and keep the earlier code. The workbench SHALL print each line of the watch after `wishem: `. With no code part, a rewind SHALL send the current code, also with no library.

#### Scenario: A change of a handler

- **WHEN** the workbench runs, and a person changes `+ 1` to `+ 10` in `AppBar.ts`
- **THEN** the terminal shows `wishem: the scripts are loaded again (version 2): AppBar`, and the next rename of the title adds 10 to `renames`

#### Scenario: A script with an error

- **WHEN** a person adds a line `}` at the end of `AppBar.ts`
- **THEN** the terminal shows `wishem: the scripts cannot be loaded again: AppBar.ts: …`, the part `update` holds `reloadError`, and the next rename of the title adds the number of the earlier code

#### Scenario: A removed script stops

- **WHEN** the workbench runs, and a person removes `AppBar.ts` and `AppBar.script.json` from the scripts folder
- **THEN** the terminal shows `wishem: the scripts are loaded again (version 2): AppBar`, and the next rename of the title does not change `renames`

#### Scenario: A rewind across a reload

- **WHEN** in a construct with no part `code`, a rename with the version 1 gives `renames` `1`, a reload gives the version 2 that adds 10, a rename gives `renames` `11`, and `hub/rewind` returns to the first rename
- **THEN** `renames` is `1`, the port sends `update/reload` with the version 2 after the `hub/rewind`, and the next rename adds 10

#### Scenario: A reload with a scripts folder that is a copy

- **WHEN** the workbench runs with `--scripts` for a copy of the scripts folder, and a person changes the file in the copy
- **THEN** the reload comes as for the base folder

#### Scenario: A rewind across a reload with the part code

- **WHEN** the workbench runs, a rename with the version 1 gives `renames` `1`, a person changes `+ 1` to `+ 10` in `AppBar.ts`, a rename gives `renames` `11`, and `hub/rewind` returns to the first rename
- **THEN** `renames` is `1`, `AppBar.ts` has its first bytes, the terminal shows `wishem: the scripts are loaded again (version 3): AppBar`, and the next rename adds 1

#### Scenario: A rewind during a load of the undone code

- **WHEN** a person adds a handler `reload` that sets the title to `AppBar.ts`, the state has that code, its load is in progress, and `hub/rewind` returns to the position before the edit
- **THEN** the handler does not run, the title is the title of that position, and the next `update/reload` has the restored code

#### Scenario: A load that also has a newer hand edit

- **WHEN** the load in progress at the rewind also has a hand edit of a different script that the state did not have yet
- **THEN** the `reload` handlers of that load can run one time, and then the workbench loads the restored code with the hand edit

#### Scenario: A rewind to a position with a script that has an error

- **WHEN** a person changes `+ 1` to `+ 30` in `AppBar.ts`, the reload comes, the person adds a line `}` at the end, and a client rewinds to the position before the edits and then to the position after them
- **THEN** the file has the `}` again, the part `update` holds `reloadError`, the next rename adds 30, and no handler `reload` ran after the second rewind

#### Scenario: A handler of reload in code that a rewind removes

- **WHEN** a person adds a handler `reload` that sets the title to `AppBar.ts`, the reload sets the title, and `hub/rewind` returns to the position before the edit
- **THEN** at the end, the title is the title of that position, and the last `update/reload` ran no handler
