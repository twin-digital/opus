# Spec Delta

## MODIFIED Requirements

### Requirement: An undo removes the new files

The button `Undo` of the bar `Changes` SHALL remove the two files of the last `New script` or `New view`, and SHALL remove the props of the last `Add to the prop map`. A rewind of the hub to the input before them SHALL do the same. The tab `Code` SHALL then show the files of the code part, and the editor SHALL keep no draft of a removed file.

#### Scenario: Undo of New script

- **WHEN** a person selects `New script` for `Player`, and then presses `Undo: new scripts/Player.ts`
- **THEN** `Player.ts` and `Player.script.json` are gone from the scripts folder, the tab shows `New script` again, and `File` does not name `scripts/Player.ts`

#### Scenario: A draft of a removed file

- **WHEN** a person types one character in the new `scripts/Player.ts`, and a rewind removes the file
- **THEN** the check before a close does not name `scripts/Player.ts`
