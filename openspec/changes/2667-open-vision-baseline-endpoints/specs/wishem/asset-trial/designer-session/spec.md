## MODIFIED Requirements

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
