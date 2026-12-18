# Design record

Alternatives that the design rejected, and the related issues.

## Alternatives

- Alternative: a folder outside the run. Rejected: the operator then has two folders to make, and a run folder copy loses the screenshots.
- Alternative: the permission mode `default` with a prompt. Rejected: a headless designer agent has no person to answer a prompt, so each prompt is a refusal. With `dontAsk`, a tool that no allow rule names is refused in the same way, and the preflight proves the allow rules.
- Alternative: the designer agent works in the work folder and uses relative paths. Kept as well (D5), but the driver rule makes the folder right also when the designer agent changes its folder.
- Alternative: the preflight checks the settings file with rules only (no model call). Rejected: the owner requires the proof with the real config and permission mode, and only the real Claude command shows how it applies them.

## Related issues

- #2523 (open Bug, PR 2630): the Read limit of the art judge. Other package and other agent; this change does not touch it.
- #2667 (open vision) and #2669 (limits) change the run configuration and the gateway. This change adds no key of the configuration, so the plans do not collide. `run.json` gets `work`; a merge of the three needs no rule.
- #2670 (the Image type change of the agent): no overlap.
