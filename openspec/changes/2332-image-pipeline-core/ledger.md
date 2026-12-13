# SDD ledger — plan: openspec/changes/2332-image-pipeline-core/tasks.md

Worktree `.claude/worktrees/2332-apply`, branch `2332-apply` off `origin/main` 78a524990.
Review files: `.superpowers/T<n>-review.txt`. Triage: `triage.md`.

## Pre-flight

| Tasks | Interface or file | Found |
| ----- | ----------------- | ----- |
| 1 and 2 | `stageMark`, `StageSidecar`, `StagePicture` | match the design "Interfaces" |
| 1 and 5 | `stage()`, `scripts/src/node.ts`, `src/digests.ts` | no conflict |
| 2 and 3, 4, 6 | `readPipeline`, `componentMark`, `builtInDefinitions`, `src/index.ts` | match; each later task only adds exports |
| 3 and 6 | `actions`, `runPlan`, `PipelineHost` | match |
| 4 and 7 | `attachPipelines`; `render.mjs` images | match; each task runs `render.mjs` again after its merge of `main` |
| 5 and 7 | `stagesFolder`, `builtInScripts` | match |
| each task | its own tests against its own code and files | agrees |

The scan found no conflict.
