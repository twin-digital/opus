# Spec Delta

## MODIFIED Requirements

### Requirement: A call of call-tools can refer to the result of an earlier call

A string in the `arguments` of a call SHALL be able to refer to a field of the result of an earlier call with the form `$<n>.<path>`, where `<n>` is the number of the call. A part `{{$<n>.<path>}}` inside a longer string SHALL give the text of that field in its place. A reference that does not resolve SHALL give an error line that names the call and the field. The script SHALL send no call for that line and SHALL continue with the next call.

#### Scenario: A reference to the result of an earlier call

- **WHEN** call 5 is `addComponentType` and its result has the key `componentType`, and call 6 is `addEntity` with the component `type` `"$5.componentType"`
- **THEN** call 6 gets the ID that call 5 made, and its line is `ok`

#### Scenario: A reference inside a text

- **WHEN** call 6 is `writeScript` with a `code` that holds `const IMAGE = '{{$5.componentType}}'`
- **THEN** the code that the tool server gets holds the ID that call 5 made in place of the reference

#### Scenario: A reference that does not resolve

- **WHEN** a call has the argument `"$5.missing"` and the result of call 5 has no key `missing`, or has the argument `"$9.id"` and call 9 did not run, or has a text with `{{$5.missing}}`
- **THEN** the line of that call is an error that names the call number and the field (`call 5 has no field "missing"`, `call 9 has no result`), the script sends no call for it, and the next calls are sent

## ADDED Requirements

### Requirement: The script call-tools sends the calls of a guide topic

The script `call-tools.ts` SHALL take `--topic <name>` with `--service <url>` in place of `--calls`. It SHALL send the calls of the section `The calls` of that guide topic, with each value from an earlier result as a reference, the code blocks of the topic in place of their placeholders, and the address of the fake image service replaced by `--service`.

#### Scenario: The calls of a topic

- **WHEN** a person runs `call-tools.ts --topic generators --service http://127.0.0.1:5383/v2/create-image-pixen` with a product that has no image type
- **THEN** the command prints 7 result lines, each with `: ok `, the workbench shows the generator, and its `service` field holds the URL of the option

#### Scenario: A topic with no calls

- **WHEN** a person runs `call-tools.ts --topic assets`, or gives `--topic` and `--calls` together, or `--topic` with no `--service`
- **THEN** the command prints one line that names the problem, starts no workbench, and stops with exit code 1
