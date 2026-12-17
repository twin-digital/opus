# Spec Delta

## MODIFIED Requirements

### Requirement: Each file keeps its text while the panel is open

Each file SHALL keep its text that is not saved, and its undo, while the panel is open, also when the person selects a different file or the tab `Wish`. When a file leaves the code part, the editor SHALL drop its text that is not saved: the path SHALL leave `File`, the mark `Not saved`, and the check before a close.

#### Scenario: Text kept across files

- **WHEN** the person changes `scripts/Count.ts`, selects `views/Count.tsx`, and selects `scripts/Count.ts` again
- **THEN** the editor shows the changed text and `Not saved`, and Ctrl+Z removes the change

#### Scenario: A file that leaves the code part

- **WHEN** the person changes `scripts/Count.ts` and a rewind removes the file
- **THEN** `File` does not name `scripts/Count.ts`, and `Back to the product panel` closes with no check
