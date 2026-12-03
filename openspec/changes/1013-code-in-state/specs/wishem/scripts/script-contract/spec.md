# Spec Delta

## MODIFIED Requirements

### Requirement: The digests follow the files of the folder

A helper file SHALL be a regular file of the folder with a code file name of `wishem/core/code` that is not a code file or a sidecar of a script. Each other file (a generated file, a test file, a swap or backup file of an editor) and a file in a sub-folder SHALL NOT change a digest, and the watch SHALL NOT report it. The reader of digests SHALL hash the files and import nothing.

#### Scenario: A changed generated file

- **WHEN** a test changes `Count.script.gen.ts` and loads the folder again
- **THEN** no digest changes

#### Scenario: A changed file in a sub-folder

- **WHEN** a test changes a file in a sub-folder of the folder and reads the digests again
- **THEN** no digest changes

#### Scenario: Reading the digests

- **WHEN** a test reads the digests of a folder that holds a code file with a top-level error
- **THEN** the read gives the digests and does not fail, and it imports no file

#### Scenario: A swap file or a backup file of an editor

- **WHEN** a test adds `Count.ts~`, `.Count.ts.swp`, `4913`, and `notes.md` to the folder, and reads the digests again
- **THEN** no digest changes, and the watch reports no change

#### Scenario: A sidecar with a name that is not a code file name

- **WHEN** a folder holds `.Count.script.json`
- **THEN** the loader loads no script from it

## ADDED Requirements

### Requirement: The digests of texts equal the digests of a folder

The package `scripts` SHALL give the digests of a map from file names to texts, and of the scripts of a code part. They SHALL be equal to the digests of a folder with the same code files.

#### Scenario: The sample scripts

- **WHEN** a test reads the digests of a folder with scripts, sidecars, a helper file, and a generated file, and of the code part of the same folder
- **THEN** the digest of each script and the digest of the set are equal

#### Scenario: A changed text

- **WHEN** the text of one code file of the part changes
- **THEN** the digest of its script and of the set change, and the digest of a different script does not

### Requirement: A file of a script that is not state fails the load

The loader and the reader of digests SHALL read each code file, sidecar, and helper file by the rule of `wishem/host-nodejs/code-storage`: a regular file, no more than `CODE_LIMITS.fileBytes` bytes, UTF-8 text with no U+0000. When a file does not follow the rule, the load SHALL fail with a line that names the file, and no script of the folder SHALL run.

#### Scenario: A code file or a helper that is not state

- **WHEN** a test makes a code file or a helper file a symbolic link, or a file above the limit, and loads the folder
- **THEN** the load fails with a line that names that file
