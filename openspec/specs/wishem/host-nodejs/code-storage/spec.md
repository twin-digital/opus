# wishem/host-nodejs/code-storage Specification

## Purpose

Defines the code storage: the subsystem that keeps the files of the code folders of a project and a code part in agreement in the two directions, and that keeps each file that it overwrites or removes. A folder can be only read: the code part then follows its files.

## Requirements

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

The storage SHALL NOT read or write a code file name that is a symbolic link, a folder, or a special file, and SHALL NOT take a file that is not UTF-8 text, holds U+0000, or is above a limit of the code part. It SHALL print one line that names the file and the reason, and SHALL NOT write or remove such a file. The page server SHALL NOT serve or run a view file that is not state, and the start script SHALL print one line for it.

#### Scenario: A link out of the folder

- **WHEN** `Leak.ts` of the scripts folder is a symbolic link to a file out of the folder, at the start, or made while the construct runs
- **THEN** the part does not hold the text of the target, the terminal shows one line that names `Leak.ts`, and no write changes the link or its target

#### Scenario: A view file that is not state

- **WHEN** `Leak.tsx` of a views folder (workbench or product) is a symbolic link, or `Big.tsx` is above the limit
- **THEN** the terminal shows one line that names the file and the reason, the page server refuses the file, and the product view list does not hold it

#### Scenario: A rewind to a file that is now a link

- **WHEN** the part held `scripts/Color.ts`, a person replaces the file with a link, and a rewind gives a different text of it
- **THEN** the link and its target do not change, and the terminal shows one line that the file is not written

#### Scenario: A file that is not text

- **WHEN** a person saves `data.json` of the scripts folder with bytes that are not UTF-8
- **THEN** the part keeps its earlier text of the file, and the terminal shows one line that names the file

#### Scenario: A FIFO

- **WHEN** a FIFO takes the place of `Color.ts` while the storage is held before its write
- **THEN** the process does not block, the FIFO stays, and the terminal shows one line that names the file

#### Scenario: More files than the limit

- **WHEN** a scripts folder has 1005 code files at the start, and a person then edits one of the first 1000
- **THEN** the part holds 1000 files, the terminal shows one line for each of the five other files, and the record holds one `set-files` with the edit only

#### Scenario: A file that grows above the total

- **WHEN** a person makes one file of the part so large that the files together are above the limit of the part
- **THEN** only that file is held, and a rewind writes each other file

### Requirement: A hand edit is an input

When a person adds, changes, or removes a code file, the storage SHALL send one `set-files` with the new text, or with `null`. The source SHALL be the input subsystem of the storage. The storage SHALL take an edit after 50 milliseconds with no change of a code file of its folders, and the files of one burst SHALL be one input. The storage SHALL take a text that has faults as code.

#### Scenario: An editor that renames and an editor that writes in place

- **WHEN** a test saves `Color.ts` through a temporary file and a rename, and then in place with less than 50 milliseconds between its two steps
- **THEN** the record holds one `set-files` with each text

#### Scenario: A burst of saves

- **WHEN** a test saves `Color.ts` 20 times and `Color.script.json` one time with less than 50 milliseconds between the saves
- **THEN** the record holds one `set-files` with the last text of both files

#### Scenario: Code with a fault

- **WHEN** a person saves `Color.ts` with a syntax error
- **THEN** the part holds that text, and no write changes the file

#### Scenario: A removed file

- **WHEN** a person removes `Color.ts` and `Color.script.json` with less than 50 milliseconds between the two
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

After each change of the code part, also by a rewind, the storage SHALL write each file that differs from its last sync, and SHALL remove each file that the part does not have and that was state. The file SHALL keep its permission bits. The storage SHALL prepare all files of a job, and then write and remove them with no other work of the process in between: code files before sidecars, removals of sidecars before code files. It SHALL print one line for each file.

#### Scenario: A rewind

- **WHEN** a hand edit changed `Color.ts`, a second one added `New.ts` and `New.script.json`, and a rewind returns to the state before them
- **THEN** `Color.ts` has the earlier bytes, the two new files do not exist, and the part and the folder are equal

#### Scenario: The order

- **WHEN** one input adds a code file and its sidecar, and one input removes them
- **THEN** the sidecar exists at no time with no code file

#### Scenario: The code and the sidecar in one step

- **WHEN** one input changes `Color.ts` and `Color.script.json`
- **THEN** no event of the process comes between the two writes

#### Scenario: A path that differs only in case

- **WHEN** the file system has no case, and one input removes `scripts/color.ts` and adds `scripts/Color.ts`
- **THEN** the temporary file of the new text exists before the removal, the removal comes directly before the write, the folder has `Color.ts` with the new text, and the replaced folder has `color.ts` with its text

#### Scenario: A new file whose name differs only in case from a file that is not state

- **WHEN** the file system has no case, the folder has a link `color.ts`, and an input adds `scripts/Color.ts`
- **THEN** the link stays, the terminal shows one line that `Color.ts` cannot be written, and the storage writes the other files of the job

### Requirement: A reader gets no partial file

While the storage writes a file, a reader SHALL get the whole text before the write, the whole text after it, or, for a moment, no file. A reader SHALL NOT get a partial file.

#### Scenario: No partial file

- **WHEN** a test reads `Color.ts` in a loop while the part changes it between two texts of 200 KiB
- **THEN** each read gives one of the two texts or no file, and no read gives a different text

### Requirement: The storage keeps each file that it overwrites or removes

When a write or a removal takes a file from its path, the storage SHALL move that file to `.wishem/replaced/<time>/<path of the file>` of the model folder of its target, and the line of the terminal SHALL name it. All files of one step SHALL be in one folder, which no other step uses. When the folder cannot be made, the write SHALL be a failed write. When the moved file cannot go there, it SHALL stay next to its path, and the line SHALL name it.

#### Scenario: A rewind over a hand edit

- **WHEN** a person edits `Color.ts`, and a rewind returns to the state before the edit
- **THEN** `Color.ts` has the earlier text, the terminal shows `wrote <path> (the file before it: <replaced file>)`, and the replaced file has the name `Color.ts` and the bytes of the hand edit, also after the construct stops and after the next start

#### Scenario: A removal

- **WHEN** a person adds `New.ts`, and a rewind removes it
- **THEN** the line `removed <path> (the file before it: <replaced file>)` names a file with the text of `New.ts`

#### Scenario: Two files in one step

- **WHEN** a rewind replaces hand edits of `Color.ts` and `Color.script.json`, and a second rewind replaces a hand edit of `Color.ts`
- **THEN** the first two files are in one folder below `scripts/`, and the third one is in a different folder

#### Scenario: The replaced folder cannot be made

- **WHEN** `.wishem` of the model folder is a file, and a rewind changes `Color.ts`
- **THEN** `Color.ts` keeps the hand edit, the terminal shows one line that the file before it cannot be kept, and the next change after the cause is gone writes the file

#### Scenario: A model folder on a different file system

- **WHEN** the move to the replaced folder gives `EXDEV`
- **THEN** `Color.ts` has the new text, and after the second read of the storage the replaced folder has the bytes of the file before it, and the code folder has no moved file

#### Scenario: A write through an open handle

- **WHEN** a program opened `Color.ts` before a write of the storage, and writes to its handle after it and before the second read
- **THEN** `Color.ts` has the text of the part, the replaced file has the text of the program, and the terminal shows one line that names the replaced file

#### Scenario: A new file

- **WHEN** an input adds `New.ts` that the folder does not have
- **THEN** the storage makes no replaced folder, and the line is `wrote <path>`

### Requirement: A replaced file is never overwritten

The storage SHALL NOT overwrite a replaced file, also with a second write in one job, a put back, a repair, or a copy to a different file system. A file whose name is taken in its replaced folder SHALL go to a new one.

#### Scenario: Two writes of one file in a row

- **WHEN** a rewind replaces a hand edit of `Color.ts`, and an input changes `Color.ts` again during the job of that write
- **THEN** each text that the storage took from the path is in its own replaced file, also the hand edit

#### Scenario: A name that is taken

- **WHEN** the replaced folder of a step has a file with the name of the moved file
- **THEN** that file keeps its bytes, and the moved file is in a new replaced folder that the line names

### Requirement: Wishem does not read or remove a replaced file

No undo, no start, no watch, and no other program of Wishem SHALL take code from a replaced file. Wishem SHALL NOT remove a replaced file. A person can remove the folders at any time.

#### Scenario: A restart

- **WHEN** a construct with replaced files stops and starts again, and a rewind replaces one more file
- **THEN** each earlier replaced file has its bytes, and the part holds no text of them

#### Scenario: A copy of a model folder

- **WHEN** the model folder of the base workbench has a replaced file, and a person writes the workbench archive or runs `wishem new`
- **THEN** the archive and the new project hold no `.wishem/` of that model folder and no file of the storage

#### Scenario: A person removes the folder

- **WHEN** a person removes `.wishem/replaced/` while the construct runs, and a rewind then replaces a file
- **THEN** the write works, a new folder has the replaced file, and no input comes from the removal

### Requirement: A line names the hand edits that a rewind replaced

When a rewind replaced or removed files whose text came from a hand edit of this run, the storage SHALL print one line with the code paths, the replaced folder, and the sequence number before the rewind. A rewind to that number SHALL give the hand edits again while the record of the run has it. A file that a person removed and that the rewind makes again is not in the line: its line is `wrote`. A text that a different program wrote to the file counts as a hand edit.

#### Scenario: Back and again

- **WHEN** a person edits `Color.ts` and `Count.ts`, a rewind returns to the state before, and a second rewind goes to the number of the line
- **THEN** the terminal shows one line with both paths, the folder, and the number, and after the second rewind both files have the hand edits

#### Scenario: A removal by a person

- **WHEN** a person removes `Color.ts`, and a rewind returns to the state before
- **THEN** the terminal shows `wrote <path>`, and no line of replaced hand edits

#### Scenario: A text that no person made

- **WHEN** an input of a different subsystem changes `Color.ts`, and a rewind restores the first text
- **THEN** the terminal shows the line `wrote`, and no line of replaced hand edits

### Requirement: A start repairs a write that a crash cut

Before the first read of the code folders, a start SHALL put back each file that a write moved and that is not at its path. When the path has a file, the moved file SHALL go to a replaced folder. A moved file that is the same file as its path SHALL lose only its second name. Each file that it moves SHALL give one line. A second repair SHALL change nothing. A repair that fails SHALL give one line, and the start SHALL go on. A program with no code storage does not repair a folder.

#### Scenario: A kill at each step

- **WHEN** the process of the storage is killed before the move, after the move, after the compare, after the new file is placed, or before the moved file is in the replaced folder, and the construct starts again
- **THEN** `Color.ts` has the whole text before the write or the whole text of the write, the text before the write is at the path or in the replaced folder, the part has the text of the disk, and the folder has no moved file

#### Scenario: A save after the crash

- **WHEN** the process is killed after the move, a person saves `Color.ts` with a third text, and the construct starts again
- **THEN** `Color.ts` has the text of the person, and the moved file is in a replaced folder with one line

#### Scenario: A removal that a crash cut

- **WHEN** the process is killed after the move of a removal, and the construct starts again
- **THEN** the file is at its path again, with one line

#### Scenario: Three moved files of one path

- **WHEN** a code folder has three moved files of `Color.ts` with three texts and no `Color.ts` at the start
- **THEN** the newest one is at the path, and the two other texts are in two replaced folders

#### Scenario: A link back that a crash cut

- **WHEN** the moved file and its path are the same file at the start
- **THEN** the path has its text, the moved name does not exist, and no replaced folder is made

### Requirement: A folder with no hard links

When the file system of a code folder has no hard links, the storage SHALL print one line for the folder before its first write and SHALL keep the folder in agreement in the same way. A save in the time between the last look at the path and the write can then be lost. The text that the storage replaces SHALL be kept, as in each other folder. A start with no write SHALL make no file in a code folder.

#### Scenario: No hard links

- **WHEN** each `link` in the scripts folder fails with `EPERM`, a person edits `Color.ts`, and a rewind returns to the state before
- **THEN** the terminal shows one line before the write, `Color.ts` has the earlier text, and the replaced file has the hand edit

#### Scenario: A start with no write

- **WHEN** a construct with code folders starts, takes a hand edit, and stops
- **THEN** the storage made no file in a code folder

#### Scenario: A save in a folder with no hard links

- **WHEN** a save puts a file at the path after the storage copied the old file and before its last look at the path
- **THEN** the save stays at the path and becomes an input

### Requirement: A folder can be only read

A construct MAY name a code folder that is only read. The storage SHALL read it and follow its hand edits. It SHALL make, move, link, change, and remove no file in it, also at a start after a crash, at a conflict, and at a stop. When the code part differs from its files after a rewind or an input of a different subsystem, the storage SHALL send the texts of the disk as hand edits, and SHALL print one line for the folder.

#### Scenario: A rewind over a hand edit

- **WHEN** the views folder is only read, a person edits `AppBar.tsx`, and a rewind returns to the state before the edit
- **THEN** the folder has the same entries, bytes, inode numbers, and modification times as after the edit, the terminal shows one line that the folder is only read, and the part has the hand edit again

#### Scenario: An input of a different subsystem

- **WHEN** the views folder is only read, and an input changes `views/AppBar.tsx`, adds `views/New.tsx`, and removes `views/AppBar.view.json`
- **THEN** the folder does not change, one line names it, and the part is equal to the folder again

#### Scenario: A rewind of two folders

- **WHEN** the views folder is only read, the scripts folder is not, and a rewind takes back a hand edit in each
- **THEN** the script has its earlier text, and the view has the hand edit on the disk and in the part

#### Scenario: A moved file in the folder

- **WHEN** the views folder is only read and has `.AppBar.tsx.1a2b3c4d.wishem-old` and `.AppBar.tsx.1a2b3c4d.tmp`, and the construct starts
- **THEN** both files stay, and the terminal shows no line of a repair

#### Scenario: A rewind and a stop

- **WHEN** a rewind takes back a hand edit in a folder that is only read, and the construct closes at once
- **THEN** the file keeps the hand edit, and the terminal shows one line that the file does not hold the last change of the code

### Requirement: A rewind does not remove a file that was not state

A file that was on the disk and was not state while the part did not have it SHALL NOT be removed by the storage during the run: a file of "A file that is not a regular text file is not state", a file that cannot be read, or an edit that the hub refused. When a folder could not be read at the start for a reason other than that it does not exist, the storage SHALL remove no file of it. The storage SHALL print one line for each such file that the part does not have.

#### Scenario: A large file that becomes small

- **WHEN** `Big.ts` has 300 KiB at the start, a person makes it small (the part has it), and a rewind returns to the start
- **THEN** `Big.ts` stays on the disk with its text, and the terminal shows one line `is not removed: it was not state at that position`

#### Scenario: Each other reason

- **WHEN** at the start a file is a link, a folder, a FIFO, not UTF-8 text, has U+0000, cannot be read, is above the total, is above the number of files, or is refused by the hub, a person makes it a regular small file, and a rewind returns to the start
- **THEN** the file stays on the disk, with one line

#### Scenario: A wish writes over the file of a person

- **WHEN** `Leak.ts` is a link at the start, a person makes it a text file, a wish writes `Leak`, and a rewind goes to a position before the edit of the person
- **THEN** `Leak.ts` stays on the disk with the text of the wish, and the terminal shows one line `is not removed: it was not state at that position`

#### Scenario: A wish removes a file that it wrote over the file of a person

- **WHEN** a person makes `Leak.ts` a text file, a wish writes `Leak`, and a wish then removes `Leak`
- **THEN** `Leak.ts` is removed from the disk, and the terminal shows no line `is not removed`

#### Scenario: A folder that cannot be read at the start

- **WHEN** the scripts folder cannot be listed at the start (`EACCES` or `EMFILE`), the next job can list it, and a rewind returns to the start
- **THEN** each script stays on the disk, with one line for each

#### Scenario: A folder that does not exist at the start

- **WHEN** the views folder does not exist at the start, a person makes it with `New.tsx` and edits a script, and a rewind returns to the start
- **THEN** `New.tsx` does not exist

### Requirement: A newer hand edit wins over a write

Before its first write, the storage SHALL compare each file with its last sync, and SHALL write nothing when one differs. A removal SHALL move the file away, SHALL compare what it moved, and SHALL put a moved file that differs back. A write of an existing file SHALL keep a second name of the file at the path, SHALL compare that file, and SHALL rename the new file over the path only when the path has still that file. The path of a write SHALL always have a whole file, the old or the new. A write of a new file SHALL place it only when the path has no file. A file that a person put at the path SHALL stay. The storage SHALL take the hand edit as in "A hand edit is an input", and SHALL print one line when the part had a different change of the file.

#### Scenario: A hand edit during a write

- **WHEN** an input changes `Color.ts`, the storage is held before its write, a person saves a different text, and the hold ends
- **THEN** the file has the text of the person, the part has it too, the record holds the input and then the `set-files` of the hand edit, and the terminal shows the line

#### Scenario: A save between the last compare and the move

- **WHEN** the storage compared all files of a job, and a person saves `Color.ts` directly before the move: in place, by a rename, or by a removal and a new file
- **THEN** `Color.ts` has the text of the person, the record has it, and the storage does not write the file in that step

#### Scenario: A save while the storage holds the second name

- **WHEN** the storage linked the second name of `Color.ts`, and a person saves the file by a rename or by a removal and a new file, directly after the link or directly before the new file is renamed over the path
- **THEN** `Color.ts` has the text of the person, the record has it, the replaced folder has the text before it, and the terminal shows the line that the edit stays

#### Scenario: A save after the new file is placed

- **WHEN** a person saves `Color.ts` directly after the storage placed the new file
- **THEN** `Color.ts` has the text of the person, and the record has the change and then the hand edit

#### Scenario: A new file at the path of a write

- **WHEN** an input adds `New.ts`, and a person makes `New.ts` directly before the storage places it
- **THEN** the file has the text of the person, and the record has it

#### Scenario: A removal by the person

- **WHEN** a person removes `Color.ts` directly before the move of a write
- **THEN** `Color.ts` does not exist, and the record has a `set-files` with `null`

#### Scenario: A link or a FIFO directly before the move

- **WHEN** a link, a FIFO, or a folder takes the place of `Color.ts` directly before the move
- **THEN** it is at the path with its content after the job, the target of the link does not change, and the process does not block

#### Scenario: A hand edit during a rewind of two files

- **WHEN** a rewind restores `Color.ts` and `Count.ts`, the storage is held before its first write, and a person saves `Count.ts`
- **THEN** `Count.ts` has the text of the person in the folder and in the part, and `Color.ts` has the restored text in both

#### Scenario: An editor that writes in place in two steps

- **WHEN** a person empties `Color.ts`, an input then changes a different file, and the person writes the text of `Color.ts` at the first job of that input
- **THEN** the record holds no `set-files` with an empty text

### Requirement: A write loses no save of a person

In a folder with hard links, and with the limits of the requirement "The limits of a write are known", a version of a file that a save of a person put on the disk with no error SHALL stay at its path, in the record, or in a replaced file, until that person or a later hand edit replaces it. A file that cannot go back SHALL stay next to its path, with one line, and its missing path SHALL NOT be a removal. These results are proved on Linux with local file systems only.

#### Scenario: A moved file that a later save follows

- **WHEN** a person saves `Color.ts` directly before the link, and saves it again by a rename with a different text after the link
- **THEN** `Color.ts` has the second text, the replaced folder has the first one, and the terminal shows one line that names it

#### Scenario: A file that cannot go back

- **WHEN** the moved file differs, and each way to put it back fails one time
- **THEN** the terminal shows one line with its place, the record has no `null` for it, and the next job puts it back and takes it as an edit

#### Scenario: A person puts the file back by hand

- **WHEN** a moved file could not go back, and a person moves it to its path
- **THEN** the next job follows the file again, and the record has no `null` for it

#### Scenario: Many saves and writes at one time

- **WHEN** a second process saves a file at the same time as each write of the storage, in place, by a rename, by a removal and a new file, and through an open handle
- **THEN** each save in place or through a handle that ended with no error is at the path or in a moved file: no version is lost. A save by a new file that lands during the rename of the new file of a write can be replaced

### Requirement: The limits of a write are known

While a removal has no file at the path, a program that opens, renames, or removes it can get an error, and only that program can tell the person. A write always leaves a whole file at the path. The storage SHALL give no line for a text that a program writes through a handle after the second read, and cannot see a text that a program replaces between two reads. A file of a different user that the system does not permit to link goes back by a rename, and a save in that moment can be lost. In a folder with no hard links, the storage copies the old file, and a text that a program writes through an open handle after the rename is lost.

#### Scenario: A save that opens the file for a change

- **WHEN** a program opens `Color.ts` for reading and writing while the path has no file
- **THEN** the program gets `ENOENT`, `Color.ts` has the text of the part after the write, and the next save of the program is a hand edit

#### Scenario: A handle and a model folder on a different file system

- **WHEN** the replaced folder is on a different file system, and a program writes through a handle after the copy of the moved file
- **THEN** that text is lost: it is not at the path, in the record, or in the replaced file

#### Scenario: A removal that ignores a missing file

- **WHEN** a person removes `Color.ts` with `rm -f` while the path has no file
- **THEN** the command ends with no error, and `Color.ts` has the text of the part

### Requirement: A failed write is reported and tried again

When a write or a removal fails, the storage SHALL print one line that names the file and the reason, SHALL leave the file before it at the path, SHALL stop the job, and SHALL try again at the next change of the part or of the folder. It SHALL NOT change the part. A new file whose name is taken in a different case, and a file whose name is too long for the names of a write, SHALL be held with one line until the file or its text in the part changes, and the other files SHALL be written.

#### Scenario: A name that is too long

- **WHEN** one input changes `Color.ts` and adds a file whose name is too long for the temporary file of a write
- **THEN** `Color.ts` has the new text, the terminal shows one line that the other file cannot be written, and no job shows it again while the file and its text do not change

#### Scenario: A new file that cannot be placed

- **WHEN** the storage moved `Color.ts`, and the new file cannot be placed (`ENOSPC`)
- **THEN** `Color.ts` has the text before the write, the terminal shows one line, and the part does not change

#### Scenario: A write that fails one time

- **WHEN** a rewind changes `Color.ts`, the write fails, and a later input changes `Count.ts` after the cause is gone
- **THEN** the terminal shows one line for `Color.ts`, the failure does not change the part, and then both files have the text of the part

### Requirement: A hand edit that the code part refuses stays on the disk

When the hub refuses a `set-files` of the storage, the storage SHALL print each problem with the path of the file, SHALL NOT overwrite the file, and SHALL send the edit again only when the file or the part changes. When the hub refuses a `set-files` with more than one file, the storage SHALL send the removals together, and then each other file alone, so that one file holds no other file.

#### Scenario: Too much code

- **WHEN** a person saves a file that makes the part larger than its limit, and a rewind later changes that file
- **THEN** the file keeps the text of the person, and the terminal shows the problem and the line that the file is not written

#### Scenario: A burst with one file that is refused

- **WHEN** a person saves `Color.ts`, removes `Old.ts`, and saves `Big.ts` in one burst, and the hub refuses the `set-files` because of `Big.ts`
- **THEN** the part has the new `Color.ts` and no `Old.ts`, only `Big.ts` gives a problem, and a later rewind writes `Color.ts`

### Requirement: A removed folder is not an edit

When a folder of the storage cannot be read, the storage SHALL print one line, SHALL send no input for its files, and SHALL write nothing in it. A folder that is removed, or replaced by a different folder or a link, SHALL stay so for the rest of the run, also when it has the same path and the same file system identity. The storage SHALL check it at each read and directly before each write. The files of the other folder SHALL stay in agreement.

#### Scenario: A removed scripts folder

- **WHEN** a person removes the scripts folder, and then edits a view
- **THEN** the part keeps the scripts, the record holds one `set-files` of the view, and the terminal shows one line that names the scripts folder

#### Scenario: A folder that is made again

- **WHEN** a person removes the scripts folder, makes an empty folder with the same path, and then edits a view
- **THEN** the part keeps the scripts, no input has a `null`, and the new folder stays empty

#### Scenario: A link in the place of the folder

- **WHEN** the storage is held before a write in the scripts folder, and a person replaces the folder with a link to a second folder
- **THEN** the second folder does not change, and the terminal shows one line

### Requirement: The stop of the storage loses no file

At the stop, the storage SHALL end its running job. It SHALL write the changes of the part that no hand edit blocks. For each file whose text in the part differs from its last sync, it SHALL print one line, and no line for a different file. A hand edit that the stop did not take SHALL stay on the disk.

#### Scenario: A rewind and then a stop

- **WHEN** a rewind changes `Color.ts`, and the construct closes at once
- **THEN** `Color.ts` has the restored text when the close ends

#### Scenario: An edit and then a stop

- **WHEN** the storage is held before a write of `Color.ts`, a person saves the file, and the construct closes
- **THEN** the file has the text of the person, and the terminal shows one line that the file does not hold the last change of the code

#### Scenario: A stop with nothing to write

- **WHEN** the folder has a link, a file that is too large, and a hand edit that was not taken yet, the part did not change, and the construct closes
- **THEN** the terminal shows no line that a file does not hold the last change of the code

### Requirement: The code storage keeps the folder of the kept play-tests

The code folders SHALL have an optional folder `tests`. When it is given, the code storage SHALL read, watch, and write it as it does the scripts folder and the views folder, with the name rule of the role `tests`. A file of the folder that does not follow the rule SHALL NOT be state.

#### Scenario: The first read of the folder

- **WHEN** a construct starts with a tests folder that holds `count-adds-one.playtest.json` and `notes.txt`
- **THEN** the code part holds `tests/count-adds-one.playtest.json` and no path of `notes.txt`

#### Scenario: A change of the code part writes the file

- **WHEN** an input sets `tests/count-adds-two.playtest.json` in the code part
- **THEN** the storage writes `count-adds-two.playtest.json` in the tests folder
