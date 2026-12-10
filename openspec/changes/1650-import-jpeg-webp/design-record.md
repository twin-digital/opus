# Design record

## The outline

Parts: the page (media type, target, texts, controls), the route (`POST /import`), the proof (stage, build, PixiJS), the docs.

Seams: the route contract of D4 (the page sends the media type of the bytes as `Content-Type`); `ImportType` and `importTarget` of Task 1.

Tasks:

1. The media type and the target of a file (`import-type.ts`). No dependency.
2. The route accepts the three types (`scripts/import-bytes.ts`). No dependency.
3. The page imports the three types (upload, queue, `useImport`, `ImportControls`, style guide). Needs 1.
4. The images on the stage and in a build (guide test, build test, PixiJS loader test). Needs 1, 2, and 3.
5. The docs. Needs the texts of 3.

Rule 2 of "The size of a plan": 5 tasks (not more than 9). No part can merge alone: the route alone has no caller, the page alone gets 415 from the route, and the tests of Task 4 go through the import. So the planner continued to the full plan.

## Rejected options

- A change of the type `Image` of a new project to the three explicit types: `image/*` already accepts them, and the limit comes from the import (D6). A change would also change `wishem/distribution/project` and refuse a GIF that a task script puts.
- The media type from `file.type`: the browser takes it from the name, so `x.png` with JPEG bytes would go wrong (criterion 3).
- The route finds the target: the route does not know the definitions. The page already does.
