---
'@thrashplay/wishem-agent': minor
'@thrashplay/wishem-workbench-app': patch
---

The guide no longer has the topics `generators` and `image-filters`. The topic `tasks` gives `eachImage` and its cache. The system prompt has no rule that names the removed topics. `call-tools.ts` has no option `--topic` and no option `--service`: give the calls with `--calls <file>`.

This closes #1931.
