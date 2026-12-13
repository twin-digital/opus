---
'@thrashplay/wishem-agent': minor
---

The agent has the tools `listProjectFiles` and `readProjectFile`. They read the text files of the project folder, read-only, and refuse a path outside the project, a file that can hold a secret, and a file that git ignores. The option `project` of `startToolServer`, the system prompt, and the guide topic `workbench-and-product` have the new tools and the rule to read a file that the wish names (#2235).
