## Context

`runBaseline` built the prompt with `plainPrompt(brief, slot)`: the whole text of `private/brief.md`, then the slot.

## Decisions

- **D1: the sections by heading.** `artDirection` reads the Markdown headings of the brief. A section is art direction when its heading is `The world` or `Requirements` (case does not matter, a trailing colon and a leading `The` are ignored). The text before the first heading and each other section are dropped.
- **D2: the length is a table.** `baselinePromptLength` is a table from slot name to prompt length, because the prompt differs by slot. `runBaseline` writes it to `run.json` before the first request, for the command `baseline` and for `evaluate`.
- **D3: the limit.** `PROMPT_LIMIT` stays 2000. A prompt over the limit gives the existing error, before the first request.

## Gaps

No brief builder or template in the repository names the sections. The names `The world` and `Requirements` come from the owner decision of the issue.
