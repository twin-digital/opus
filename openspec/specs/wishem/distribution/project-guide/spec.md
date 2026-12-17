# wishem/distribution/project-guide Specification

## Purpose

Defines the guide file of a Wishem project: the steps of a first game in the page, the format of each file of the project with one full example, and the checks that keep the guide true to the code and to the guide topics of the agent.

## Requirements

### Requirement: The guide has a part for the page and a part for the files

`PROJECT-GUIDE.md` SHALL have the heading `Part 1: Make a game in the page` and the heading `Part 2: The files of the project`, in this order. The guide SHALL use ASD-STE100 Simplified Technical English and the terms of the glossary of Wishem.

#### Scenario: The two parts

- **WHEN** a person opens `PROJECT-GUIDE.md` of a new project
- **THEN** the person finds the heading of part 1 before the heading of part 2

### Requirement: Part 1 gives the steps of a first game in the page

Part 1 SHALL give numbered steps, in the order of a first game: start the workbench, make an entity, make the component type `Player` with its fields, add the component, make the script and the view of the type, run the game, and play it with the arrow keys. Each step SHALL name the control of the page by its exact label. No step SHALL tell the person to write a file, to use a terminal after the start, or to make a wish.

#### Scenario: A person does the steps of part 1

- **WHEN** a person who did not write the guide does only the steps of part 1 in a new project
- **THEN** the stage shows the player, the coin, and the score, an arrow key moves the player, and the score grows by 1 when the player reaches the coin

#### Scenario: No file by hand

- **WHEN** a person reads the steps of part 1
- **THEN** no step names a file to write or a command after `wishem workbench`, and no step uses the region `Wishes`

### Requirement: Part 2 gives the format of each file of the project

Part 2 SHALL give the layout of the project folder, the IDs and the command `wishem id`, and the format of a definition file, of `state.json`, of a script and its sidecar, of a view and its sidecar, of the prop map, of an input map, and of a kept play-test.

#### Scenario: Each kind of file has its format

- **WHEN** a person looks in part 2 for the format of a script sidecar
- **THEN** the person finds the keys of the sidecar and the rules of the prop map

### Requirement: Part 2 has one full example

Part 2 SHALL have one full example game: a player that moves with the arrow keys, a coin, and a score. Each file of the example SHALL be one fenced block, with the line `File: \`<path in the project>\`` just before the block. The example SHALL hold a kept play-test that checks the score.

#### Scenario: The files of the example

- **WHEN** a person reads the example of part 2
- **THEN** each block has its path, and the blocks hold the definition file, `state.json`, the script, the script sidecar, the view, the view sidecar, and the kept play-test

### Requirement: The example files make the game in a new project

A new project with each example file of part 2 at its path SHALL pass `wishem test`, and `wishem build` of the project SHALL end with exit code 0. An automatic test SHALL do this with the guide of a new project.

#### Scenario: The example in a new project

- **WHEN** the test runs `wishem new`, writes each example block of the new `PROJECT-GUIDE.md` to its path, and runs `wishem test`
- **THEN** the kept play-test of the score passes, and `wishem build` with the paths of `README.txt` ends with exit code 0

#### Scenario: An example file that the code does not read

- **WHEN** the definition file of the example has a field with the type `integer`
- **THEN** the test fails, and its message holds the output of `wishem test`

### Requirement: A shared part has the same text in the guide and in a guide topic

A shared part SHALL start with the line `<!-- shared: <name> -->` and end with the line `<!-- /shared -->`. Each name SHALL be in `PROJECT-GUIDE.md` one time and in exactly one guide topic of the agent one time. The text between the markers SHALL be the same in the two files. The guide SHALL hold at least the shared parts `ids`, `field-types`, `model-files`, `script-files`, `view-files`, `view-sidecar`, `prop-map`, and `input-map`.

#### Scenario: Two equal texts

- **WHEN** the docs check runs and each shared part is the same in the guide and in its topic
- **THEN** the check passes

#### Scenario: A changed topic

- **WHEN** a person changes one word of the shared part `prop-map` in the topic `sidecars` and not in the guide
- **THEN** the docs check fails, and its message names `prop-map`, the two files, and the first line that is different

#### Scenario: A part in one file only

- **WHEN** the topic `model-contract` has a shared part `ids` and the guide has none, or a marker has no end marker
- **THEN** the docs check fails, and its message names the part and the file

### Requirement: The guide names no path of a computer

The docs check SHALL fail when `PROJECT-GUIDE.md` holds an absolute path of a computer: a path that starts with `/home/`, `/Users/`, `/root/`, `/workspace`, `/tmp/`, or `/var/`, or a drive letter with `:\` or `:/`. The only game of the guide SHALL be the example game of part 2 (the player, the coin, and the score).

#### Scenario: A path of a computer

- **WHEN** the guide holds `/home/sam/my-game/product`
- **THEN** the docs check fails, and its message gives the line

#### Scenario: A relative path

- **WHEN** the guide holds `product/model/state.json`
- **THEN** the docs check passes
