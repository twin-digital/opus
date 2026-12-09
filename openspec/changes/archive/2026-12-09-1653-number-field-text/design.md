# Design

## Decisions

- The rule applies to each field with a text control: `string`, `number`, and `bytes`. A select and a check box take no text.
- The rule applies to each reason: a text that is not a number, a refusal of the store, and a workbench that does not run.
- When the outcome arrives while the field has the focus, the field keeps the text.

## UI

The options and the choice come from the issue. The row uses the existing alert line. No component and no token is new.

```
count  NUMBER  [ 0        ] [Clear]
               "abc" is not saved. Type a number.
```

- States: the style guide gets the specimen `Field row, not saved, focus left`, in light and dark.
- Narrow view: a long text wraps in the alert line, and keeps its line breaks.
- Keyboard and focus: Escape removes the alert. The row does not move the focus.

## Package Impact

| Package                              | Published or private | Bump  | Why                                      |
| ------------------------------------ | -------------------- | ----- | ---------------------------------------- |
| `@thrashplay/wishem-workbench-app`   | private              | patch | The behavior of `FieldRow`.              |
| `@thrashplay/wishem`                 | private              | patch | It holds the workbench application.      |
| `@thrashplay/wishem-three-renderers` | private              | patch | It depends on the workbench application. |
| `@thrashplay/wishem-docs-check`      | private              | patch | It depends on the workbench application. |
