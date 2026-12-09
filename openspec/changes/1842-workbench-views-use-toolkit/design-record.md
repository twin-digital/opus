# Design record

Text that no implementer needs. The final review reads it.

## Other work and open bugs

- The code check does not refuse a workbench view that does not follow the rules. A rule of the check (for example, a problem for an element `input` in a workbench view) is a different change. It also changes the contract for the views that a person writes by hand.
- The toolkit has no row or grid component. A view uses utility classes for a row (D1).
- #1843 (Bug): the example keeps the save on blur; #1843 changes it. This change does not fix #1843.
- #1850 (Bug): in a project that `wishem workbench` starts, the agent cannot write a workbench view; this change does not fix #1850.
- The page draws the views of the workbench above the panels of the page, with no margin. A view with a `Panel` root has a frame, but the place of the views is not in this change.

## Moved from the design

- The toolkit exports `Badge`, `Button`, `Callout`, `Checkbox`, `Divider`, `Field`, `Panel`, `Quote`, `Select`, `Spinner`, `Table`, `Tabs`, `TaskStatus`, `TextArea`, `TextInput`, `ThemeScope`, `Thumbnail`, and `ZeroState` (`ui/src/index.ts`). The D1 table lists them.
- The owner chose these components for the workbench in the design system. The view example uses them as the panels of the page do.
- The changeset of `workbench-app` is not needed for a test file only. `review-gate.mjs` asks for a package that owns a changed file that is not `.md`, so Task 2 adds it.
- The generator view after the change:

```text
+-- Generator ---------------------------------------+
| Prompt                                             |
| [a small red fox                                 ] |
| Batch size                                         |
| [4        ]                                        |
| [Generate]  (IDLE)                                 |
| [thumbnail]                                        |
| 0 candidates                                       |
+----------------------------------------------------+
```

## Risks / Trade-offs

- [The agent still writes its own element for a control that the toolkit does not have] → D1 lists each component and its use. The system prompt points to the section. The rules are guidance; the check does not refuse such a view.
- [The list of D1 and the exports of the toolkit become different] → `guide-toolkit.test.ts` compares the section with the exports.
- [A utility class that a view uses has no CSS] → the page builds each class of a view file of the project. Only token colours exist, so a colour class outside the tokens draws no colour.
