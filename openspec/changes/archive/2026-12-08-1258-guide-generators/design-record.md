# Design record

The alternatives that the planner rejected. No implementer needs this file.

- **Files with fixed IDs in place of tool calls.** The test could copy the definitions, the script, and the view of the topic into a model folder. Rejected: the agent builds a generator with tool calls, and the rule of `wish` (#1234) applies only to a call. A test of the calls also finds a call that the tool server refuses.
- **The sample product as the product of the test.** It has the type `Image`, so call 1 would add a second type with the same label (a warning of the validation). Rejected: the fixture product has no type, and the topic tells the agent to skip call 1 when the product has an image type.
- **A `query` call to find the image type of the product.** The ID is at an index of `componentTypes` that depends on the product, so no `$n.path` names it. Rejected for the example. The text of D5 still tells the agent to query first.
- **One field for each setting in `Generation`.** Rejected: a new setting (#974) would need a new field. `settings` holds the JSON text of the request.
- **A list of the candidates in the view.** Rejected: the view of the workbench then needs the limit of 8 items. `<n> candidates` and the picked image give what the brief needs. The product panel lists `outputs`.
- **A change of `runCalls` with a hook for the code.** Rejected: `{{$n.path}}` is one rule of the resolver, and `--calls` files can use it too.
