# Spec Delta

## Purpose

Defines the code storage: the subsystem that keeps the files of the code folders of a project and a code part in agreement in the two directions, with no loss of a hand edit.

## ADDED Requirements

### Requirement: The first read takes the code files of the folders

At the start, the code part SHALL hold the text of each code file of the scripts folder and of the views folder. A generated file, a test file, a file in a sub-folder, and a file that is not a code file SHALL NOT be state. A folder that cannot be read SHALL give no file and one line.

#### Scenario: The sample product

- **WHEN** a construct starts with copies of the scripts folder and the React views folder of the sample product
- **THEN** the part holds the code files and the sidecars, and no file `.script.gen.ts` or `.test.tsx`

#### Scenario: A helper in a sub-folder

- **WHEN** the scripts folder holds `colors.ts` and `lib/more.ts`
- **THEN** the part holds `scripts/colors.ts` and no path of `lib`

#### Scenario: A folder that does not exist

- **WHEN** a construct starts with a views folder that does not exist
- **THEN** the terminal shows one line that names the folder, the part holds no view, and the construct starts

### Requirement: A file that is not a regular text file is not state

The storage SHALL NOT read and SHALL NOT write a code file name that is a symbolic link, a folder, or a special file. It SHALL NOT take a file that is not UTF-8 text, holds U+0000, or is above a limit of the code part. It SHALL print one line that names the file and the reason. While the disk has such a file, the storage SHALL NOT write or remove it.

#### Scenario: A link out of the folder

- **WHEN** `Leak.ts` of the scripts folder is a symbolic link to a file out of the folder, at the start, or made while the construct runs
- **THEN** the part does not hold the text of the target, the terminal shows one line that names `Leak.ts`, and no write changes the link or its target

#### Scenario: A rewind to a file that is now a link

- **WHEN** the part held `scripts/Color.ts`, a person replaces the file with a link, and a rewind gives a different text of it
- **THEN** the link and its target do not change, and the terminal shows one line that the file is not written

#### Scenario: A file that is not text

- **WHEN** a person saves `data.json` of the scripts folder with bytes that are not UTF-8
- **THEN** the part keeps its earlier text of the file, and the terminal shows one line that names the file

### Requirement: A hand edit is an input

When a person adds, changes, or removes a code file, the storage SHALL send one `set-files` with the new text, or with `null`. The source SHALL be the input subsystem of the storage. The storage SHALL take an edit after 50 milliseconds with no change of a code file of its folders, and the files of one burst SHALL be one input. The storage SHALL take a text that has faults as code.

#### Scenario: An editor that renames and an editor that writes in place

- **WHEN** a test saves `Color.ts` through a temporary file and a rename, and then in place
- **THEN** the record holds one `set-files` with each text

#### Scenario: A burst of saves

- **WHEN** a test saves `Color.ts` 20 times and `Color.script.json` one time with less than 50 milliseconds between the saves
- **THEN** the record holds one `set-files` with the last text of both files

#### Scenario: Code with a fault

- **WHEN** a person saves `Color.ts` with a syntax error
- **THEN** the part holds that text, and no write changes the file

#### Scenario: A removed file

- **WHEN** a person removes `Color.ts` and `Color.script.json`
- **THEN** the record holds one `set-files` with two `null` values

### Requirement: A write of the storage does not come back as an input

The storage SHALL send no input for a file whose text equals the part or its last sync. A hand edit SHALL be followed also after the storage wrote that file.

#### Scenario: A write and then a hand edit

- **WHEN** an input changes `scripts/Color.ts`, the storage writes the file, and a person then edits the file
- **THEN** the record holds the first input and one `set-files` of the hand edit, and no other input

#### Scenario: Two storages on one folder

- **WHEN** two constructs keep one folder, and an input of the first one changes a file
- **THEN** the second one gets one `set-files`, and the first one gets none

### Requirement: A change of the code part writes the files

After each change of the code part, also by a rewind, the storage SHALL write each file that differs from its last sync and SHALL remove each file that the part does not have. Each write SHALL be atomic: a reader sees the old text or the new text. The file SHALL keep its permission bits. The storage SHALL write code files before sidecars, and SHALL remove sidecars before code files. It SHALL print one line for each file that it wrote or removed.

#### Scenario: A rewind

- **WHEN** a hand edit changed `Color.ts`, a second one added `New.ts` and `New.script.json`, and a rewind returns to the state before them
- **THEN** `Color.ts` has the earlier bytes, the two new files do not exist, and the part and the folder are equal

#### Scenario: No partial file

- **WHEN** a test reads `Color.ts` in a loop while the part changes it between two texts of 200 KiB
- **THEN** each read gives one of the two texts

#### Scenario: The order

- **WHEN** one input adds a code file and its sidecar, and one input removes them
- **THEN** the sidecar exists at no time with no code file

### Requirement: A newer hand edit wins over a write

Directly before each write or removal, the storage SHALL compare the file with its last sync. When they differ, the storage SHALL NOT write, SHALL take the hand edit as in "A hand edit is an input", and SHALL then compare the part and the folder again. When the part had a different change of the same file, the storage SHALL print one line that the hand edit stays.

#### Scenario: A hand edit during a write

- **WHEN** an input changes `Color.ts`, the storage is held before its write, a person saves a different text, and the hold ends
- **THEN** the file has the text of the person, the part has it too, the record holds the input and then the `set-files` of the hand edit, and the terminal shows the line

#### Scenario: A hand edit during a rewind of two files

- **WHEN** a rewind restores `Color.ts` and `Count.ts`, the storage is held before its first write, and a person saves `Count.ts`
- **THEN** `Count.ts` has the text of the person in the folder and in the part, and `Color.ts` has the restored text in both

#### Scenario: An editor that writes in place in two steps

- **WHEN** a person empties `Color.ts`, an input then changes a different file, and the person writes the text of `Color.ts` at the first job of that input
- **THEN** the record holds no `set-files` with an empty text

### Requirement: A failed write is reported and tried again

When a write or a removal fails, the storage SHALL print one line that names the file and the reason, SHALL stop the job, and SHALL try again at the next change of the part or of the folder. It SHALL NOT change the part.

#### Scenario: A write that fails one time

- **WHEN** a rewind changes `Color.ts`, the write fails, and a later input changes `Count.ts` after the cause is gone
- **THEN** the terminal shows one line for `Color.ts`, the failure does not change the part, and then both files have the text of the part

### Requirement: A hand edit that the code part refuses stays on the disk

When the hub refuses a `set-files` of the storage, the storage SHALL print each problem with the path of the file, SHALL NOT overwrite the file, and SHALL send the edit again only when the file or the part changes.

#### Scenario: Too much code

- **WHEN** a person saves a file that makes the part larger than its limit, and a rewind later changes that file
- **THEN** the file keeps the text of the person, and the terminal shows the problem and the line that the file is not written

### Requirement: A removed folder is not an edit

When a folder that the storage watches cannot be read, the storage SHALL print one line, SHALL send no input for its files, and SHALL write nothing in it. The files of the other folder SHALL stay in agreement.

#### Scenario: A removed scripts folder

- **WHEN** a person removes the scripts folder, and then edits a view
- **THEN** the part keeps the scripts, the record holds one `set-files` of the view, and the terminal shows one line that names the scripts folder

### Requirement: The stop of the storage loses no file

At the stop, the storage SHALL end its running job. It SHALL write the changes of the part that no hand edit blocks. For each file that does not hold the part, it SHALL print one line. A hand edit that the stop did not take SHALL stay on the disk.

#### Scenario: A rewind and then a stop

- **WHEN** a rewind changes `Color.ts`, and the construct closes at once
- **THEN** `Color.ts` has the restored text when the close ends

#### Scenario: An edit and then a stop

- **WHEN** the storage is held before a write of `Color.ts`, a person saves the file, and the construct closes
- **THEN** the file has the text of the person, and the terminal shows one line that the file does not hold the last change of the code
