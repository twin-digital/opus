# Design record

## The reason for D5

Without this decision, a try view of the workbench in a wish that changes only the product forces a reply tag `workbench`. That breaks the rule "The reply names only the files that stay" (D6). So:

## The delta spec of the guide (D6)

The delta spec of `wishem/agent/guide` modifies the scenarios of "The guide and the system prompt give the tools that write code", and puts the names of the two tools in the new requirement "The guide and the system prompt give the tools that remove code". Reason: the text of the requirement on `main` has 465 characters, and `openspec validate --strict` warns above 500.
