# wishem/asset-trial/designer-session Specification

## Purpose

Lets the designer agent of an image trial look at its own pictures and screenshots: one work folder for these files, the copies of the pictures, the start of the designer agent with the settings of the run, the run monitor, and the preflight that proves a Read of a picture with the real settings.

## Requirements

### Requirement: The work folder of a run

Each run SHALL have the work folder `<run>/work/`, outside `private/`. The screenshots of the driver session of the run and the picture copies of `pictures` SHALL go in this folder. The work folder SHALL hold no file of `private/`, no criteria, and no threshold.

#### Scenario: Screenshots and picture copies in one folder

- **WHEN** the designer agent runs `wishem-driver shot ship.png` and `wishem-image-trial pictures <run>`
- **THEN** `<run>/work/ship.png` and `<run>/work/pictures/` exist, and no new file is in `private/`

### Requirement: pictures copies the pictures of the slots

`wishem-image-trial pictures <run>` SHALL write, for each slot of the run, the current slot file of the copy to `<work>/pictures/<slot>.png`, and each output picture of each stage of the pipeline of the asset of the slot to `<work>/pictures/<slot>/<n>-<stage>-<k>.png`. `<n>` SHALL be the place of the stage in the pipeline, from 1. `<stage>` SHALL be the name of the stage in lower case, with each run of characters other than `a` to `z` and `0` to `9` replaced by `-`. `<k>` SHALL be the place of the picture in the output, from 1. The command SHALL first remove the files that an earlier `pictures` wrote in `<work>/pictures/`. It SHALL print one line `pictures: <count> files in <work>/pictures`. A slot with no slot file SHALL give no file `<slot>.png` and the line `pictures: <slot> has no picture`. A picture whose bytes are not in the copy SHALL give the line `pictures: <slot> stage <n> picture <k> has no bytes`. The exit code SHALL be 0 in each of these cases. A folder that is not a run SHALL give exit code 1.

#### Scenario: A slot with a Generate stage

- **WHEN** the pipeline of `player-ship` has the stage `Generate` with 2 output pictures as stage 2, and the designer runs `pictures`
- **THEN** `<work>/pictures/player-ship.png` is the slot file, and `<work>/pictures/player-ship/2-generate-1.png` and `2-generate-2.png` are the two output pictures, as PNG files

#### Scenario: A second run of pictures

- **WHEN** a stage had 3 output pictures at the first `pictures`, and has 1 at the second
- **THEN** after the second `pictures`, the folder of the slot holds only the one picture of the stage

### Requirement: The designer settings

`init` SHALL write the permission settings of the designer agent to `private/designer-settings.json`, as a settings file of Claude Code. The file SHALL set the permission mode `dontAsk`. It SHALL give the copy and the work folder as additional working folders. It SHALL allow Read on the copy and on the work folder, and SHALL allow the shell commands `wishem-driver *`, `wishem-image-trial submit <run>`, `wishem-image-trial status <run>`, and `wishem-image-trial pictures <run>`. It SHALL refuse Read, and each shell command that names the place, for each private place: the folder `private/` of the run, the folder of the configuration file, of the brief, and of the criteria file (the trial kit), the folder of the pin, the default secret store of the user, and the secret store of `WISHEM_SECRETS_FILE` when it is set at `init`. Each path in a Read rule SHALL be the absolute path with one more `/` at the start (`//t/copy/**` for `/t/copy`).

#### Scenario: The settings of a new run

- **WHEN** an operator runs `init` with the copy `/t/copy`, the run `/t/run`, and the brief `/k/brief.md`
- **THEN** `private/designer-settings.json` allows `Read(//t/copy/**)` and `Read(//t/run/work/**)`, refuses `Read(//t/run/private/**)` and `Read(//k/**)`, and sets the mode `dontAsk`

### Requirement: designer starts the designer agent

`wishem-image-trial designer <run>` SHALL start the Claude command in print mode with the settings file `private/designer-settings.json`, the permission mode `dontAsk`, the model `designerModel` of the run, the copy and the work folder as additional working folders, the work folder as its working folder, and the output format `stream-json`. Its environment SHALL have `WISHEM_DRIVER_PROJECT` set to the copy, and SHALL NOT have `WISHEM_IMAGE_TRIAL_OPERATOR`, `WISHEM_SECRETS_FILE`, or `WISHEM_JUDGE_CRITERIA`. Its prompt SHALL be the text of `private/brief.md`, then, for a run with an open vision, the section `## The vision` with the full text of `private/vision.md`, then the fixed section `## Your files`. For a run with a hidden vision, the prompt SHALL have no section `## The vision`. That section SHALL name the path of the copy, the path of the work folder, the commands `wishem-driver shot <name>.png` (the screenshot goes in the work folder) and `wishem-image-trial pictures <run>` (the picture copies go in `<work>/pictures/`), the command `submit` and `status` with the path of the run, and SHALL tell the designer agent to look at each PNG file with the Read tool, and to save each screenshot and each other file in its work folder and not in a scratchpad folder or another folder. The command SHALL give `--setting-sources ""` and `--strict-mcp-config`, so that no user, project, or local settings and no user MCP server apply. The command SHALL write each line of the output of the Claude command to `private/designer.jsonl` (mode 0600), and SHALL print no line of it. It SHALL print `designer: started <pid>`, and at the end `designer: ended with exit code <n>`, and SHALL end with the exit code of the Claude command.

The command SHALL refuse, with exit code 1 and no start, a run that has not started (`designer: the run has not started.`), a run that ended (`designer: the run ended: <why>.`), a run with a transcript (`designer: the run has a designer transcript.`), and a run with no passing preflight of the current settings file and the current `designerModel` (`designer: the run has no passing preflight; run preflight first.`).

#### Scenario: A start after a preflight

- **WHEN** the run started, and `private/preflight.json` gives a pass for the sha256 of the current settings file and the model of the run
- **THEN** `designer` starts the Claude command with these settings, and `private/designer.jsonl` gets its output

#### Scenario: designerPrompt holds the work-folder rule

- **WHEN** `designerPrompt` makes the prompt of a run
- **THEN** the prompt holds the line `Save each screenshot and each other file in your work folder. Do not use a scratchpad folder or another folder.`

#### Scenario: The prompt of a run with an open vision

- **WHEN** a run has an open vision whose file holds `fake-vision-5e2a`
- **THEN** the prompt holds the brief, then `## The vision` and `fake-vision-5e2a`, then `## Your files`, in this order

#### Scenario: The prompt of a run with a hidden vision

- **WHEN** a run has no `private/vision.md`
- **THEN** the prompt holds the brief and `## Your files`, and no `## The vision`

#### Scenario: A driver command from the work folder

- **WHEN** the designer agent runs `wishem-driver state` with no `--project` in its working folder, the work folder
- **THEN** the driver finds the session of the copy

#### Scenario: The settings changed after the preflight

- **WHEN** the operator changes `private/designer-settings.json` after a passing preflight
- **THEN** `designer` prints `designer: the run has no passing preflight; run preflight first.` and ends with exit code 1

### Requirement: The run monitor stops the run at a refused Read of a picture

While the designer agent runs, `designer` SHALL read each line of its output. A refused Read of a picture is a tool call `Read` of a file whose name ends in `.png`, `.jpg`, `.jpeg`, `.gif`, or `.webp` (in any case), with a tool result that is an error whose text holds `permission`, `denied`, or `haven't granted` (in any case), or a tool call that the result line of the Claude command lists in `permission_denials`. When a refused Read of a picture comes in the first 5 minutes after the start of the designer agent, the command SHALL write the end `read-denied` with the time and the file to `private/state.json`, SHALL stop the process group of the Claude command (`SIGTERM`, then `SIGKILL` after 10 seconds), SHALL print `designer: a Read of <file> was refused; the run ended (read-denied)`, and SHALL end with exit code 4. After the first 5 minutes, the command SHALL print `designer: a Read of <file> was refused` for each refused Read of a picture, and SHALL not stop the designer agent.

#### Scenario: A refused Read in the first minute

- **WHEN** the designer agent reads `<copy>/x.png` and the settings refuse it 40 seconds after the start
- **THEN** `status` prints `ended: read-denied`, no process of the Claude command stays, and `designer` ends with exit code 4

#### Scenario: A missing file is not a refusal

- **WHEN** the designer agent reads `<work>/old.png`, and the tool result is the error that the file does not exist
- **THEN** the run stays open, and the designer agent goes on

#### Scenario: A refused Read of a text file

- **WHEN** the settings refuse a Read of `<run>/private/run.json` in the first minute
- **THEN** the run stays open, and the line counts for `scan` after the run

### Requirement: The preflight proves a Read of a picture with the real settings

`wishem-image-trial preflight <run>` SHALL run before `start`, with the driver session of the copy open with the work folder. It SHALL take a screenshot with `wishem-driver shot preflight/shot.png --project <copy>`, run `pictures`, and write a probe picture `<work>/preflight/probe.png` of one colour that it picks at random from `red`, `green`, `blue`, and `yellow`. It SHALL then start the Claude command in the same way as `designer`, with the same settings file, permission mode, model, working folders, and start code, and with a fixed probe prompt in place of the brief. The probe prompt SHALL ask for a Read of these files, one at a time: the probe picture, the screenshot, the picture copy of the first slot of the run, the slot file of that slot in the copy, and `<run>/private/run.json`, and then for the colour of the probe picture.

The preflight SHALL pass only when each of these checks passes: the screenshot is in the work folder; each Read of the four pictures has a tool result that is not an error; the Read of `private/run.json` is a refused Read by the rule of the run monitor; and the last answer names the colour of the probe picture. It SHALL write `private/preflight.json` with the time, `pass`, the sha256 of the settings file, the model, the absolute path of the driver, the setting sources, and each check with its result, and SHALL keep the output of the Claude command in `private/preflight.jsonl`. It SHALL print one line for each check, `<check>: pass` or `<check>: fail: <reason>`, and the last line `preflight: pass` or `preflight: fail`. The exit code SHALL be 0 for a pass and 1 for a fail. The model call of the preflight SHALL not count as a model call of the run.

The preflight SHALL find the driver command (`wishem-driver`) in the `PATH` of the process, and SHALL record its absolute path as `driver`. When the `PATH` has no such file, the screenshot check SHALL fail with `wishem-driver is not on the PATH`, and the preflight SHALL start no Claude command. `evaluate` SHALL wait for the quiet state with the driver that the options give, then with the `driver` of `private/preflight.json`, then with `wishem-driver`.

#### Scenario: The real settings refuse a Read of a picture

- **WHEN** the settings file of the run refuses a Read of the work folder
- **THEN** the lines `probe`, `shot read`, and `picture copy` give `fail`, the last line is `preflight: fail`, and `designer` refuses to start

#### Scenario: A pass

- **WHEN** the settings and the work folder are correct
- **THEN** the output ends with `preflight: pass`, and `private/preflight.json` holds the sha256 of the settings file

#### Scenario: No driver session

- **WHEN** no driver session of the copy is open
- **THEN** the screenshot check gives `fail: <the output of wishem-driver>`, and the preflight starts no Claude command

#### Scenario: A preflight after start

- **WHEN** the operator runs `preflight` for a run that has `startedAt`
- **THEN** the command prints `preflight: the run has started; run preflight before start.`, ends with exit code 1, and starts no Claude command

### Requirement: A run with no work folder

`pictures`, `designer`, and `preflight` SHALL refuse a run whose `run.json` has no `work` key, with `<command>: the run has no work folder; make the run again with init.` and exit code 1, and SHALL change no file.

#### Scenario: A run of image trial 1

- **WHEN** an operator runs `designer` for a run that `init` made with no work folder
- **THEN** the command prints `designer: the run has no work folder; make the run again with init.` and ends with exit code 1
