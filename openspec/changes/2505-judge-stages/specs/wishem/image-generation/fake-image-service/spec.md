# Spec Delta

## ADDED Requirements

### Requirement: The fake model command

The package SHALL have the bin `wishem-fake-claude`. It SHALL take the arguments of the model host (`wishem/update/task-model`), count the files `*.png` of its working folder, and print one JSON result `{"type": "result", "is_error": false, "result": <text>, "usage": {"input_tokens": <1000 for each image plus 100>, "output_tokens": 50, "cache_creation_input_tokens": 0, "cache_read_input_tokens": 0}}`. The text SHALL come from the first entry of the queue file that `WISHEM_FAKE_CLAUDE_QUEUE` names (one JSON string for each line; the fake removes the line), or else from the default: for a system text that holds `answer form: leak`, `{"leak": false, "reason": ""}`; else `{"score": <s>, "notes": ["fake note"]}`, where `s` is 40 plus the count of images times 10, at most 100. A queue entry `{"exit": <code>, "stderr": <text>}` SHALL make the fake write the text to stderr and end with the code. When `WISHEM_FAKE_CLAUDE_LOG` names a file, the fake SHALL append one JSON line for each run with the model, the count of images, and the sha256 of the system text, and with no image data and no system text.

#### Scenario: A queue of answers

- **WHEN** a test puts `not json` and `{"score": 80, "notes": []}` in the queue, and runs the fake three times with one image each
- **THEN** the texts are `not json`, `{"score": 80, "notes": []}`, and `{"score": 50, "notes": ["fake note"]}`

#### Scenario: An exit of the queue

- **WHEN** the queue holds `{"exit": 3, "stderr": "The time of the run ended."}`
- **THEN** the fake writes the text to stderr and ends with exit code 3
