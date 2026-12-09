# Spec Delta

## MODIFIED Requirements

### Requirement: The script call-tools sends the calls of a guide topic

The script `call-tools.ts` SHALL take `--topic <name>` with `--service <url>` in place of `--calls`. It SHALL send the calls of the section `The calls` of that guide topic, with each value from an earlier result as a reference, each code block of the topic in place of the placeholder that names its section, and the address of the fake image service replaced by `--service`.

#### Scenario: The calls of a topic

- **WHEN** a person runs `call-tools.ts --topic generators --service http://127.0.0.1:5383/v2/create-image-pixen` with a product that has no image type
- **THEN** the command prints 10 result lines, each with `: ok `, the workbench shows the generator and the select step `Latest`, and the `service` field of the generator holds the URL of the option

#### Scenario: A topic with no calls

- **WHEN** a person runs `call-tools.ts --topic assets`, or gives `--topic` and `--calls` together, or `--topic` with no `--service`
- **THEN** the command prints one line that names the problem, starts no workbench, and stops with exit code 1

#### Scenario: A placeholder of a section with no block

- **WHEN** a placeholder of the calls names a section that the topic does not have, or a section with no block of that language
- **THEN** the command prints one line that names the placeholder, starts no workbench, and stops with exit code 1
