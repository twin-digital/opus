# @grinbox/server

## 0.5.3

### Patch Changes

- 620997c: Give each test run its own temporary folder and remove it at the end. Remove the temporary folders that the tests of the Wishem packages and design-process leave.
- d1d3e33: Make the strict temporary folder guard wait up to 5 s for entries to go away, and name the newest file and its age for each entry that stays.
- Updated dependencies [620997c]
- Updated dependencies [d1d3e33]
  - @grinbox/shared@0.5.3

## 0.5.2

### Patch Changes

- dc1fdb5: Require Node.js 26 (`engines.node` is `26.x`).
- Updated dependencies [dc1fdb5]
  - @grinbox/shared@0.5.2

## 0.5.1

### Patch Changes

- 6709e2b: fix(deps): update build-script dependency better-sqlite3 to v13
  - @grinbox/shared@0.5.1

## 0.5.0

### Minor Changes

- 0fa5ff9: A generic IMAP backend, so a mailbox reachable only by IMAP is one grinbox can triage (grinbox 013).

  - An IMAP account is added from grinbox's own interface — host, port, whether the connection is
    encrypted from the start or upgraded, a username, and a password stored as a user-obtained
    credential — and exists once the user has accepted the four folders grinbox proposes from the
    server's advertised roles: arrival, archived, trashed, and spam. A server refusing the
    credential pauses the account and asks for the whole connection again, and one whose certificate
    will not verify is refused with nothing to waive.
  - Grinbox connects to poll and closes after, one connection at a time per account. It reads what
    the account supports from the server's capabilities and its arrival folder's permanent flags on
    every poll, so an account's gaps are visible before an operator meets them: a save and an
    activation each warn, naming the accounts, and neither is refused.
  - Two actions ship. **File** moves a message into a folder the user named literally, and
    **set aside** carries a category and a folder, categorizing where the account can and filing
    where it cannot. A category is a keyword on the message, named in what a keyword admits.
  - What grinbox does to the mailbox stays narrow: never marking a message read, moving only by the
    server's own move or a copy and a UID-scoped expunge, archiving only out of the arrival folder,
    and creating no folder anywhere.
  - The reconcile's whole-mailbox snapshot now reports a standing per message rather than a list of
    what is present, which the Gmail backend answers too.

### Patch Changes

- Updated dependencies [0fa5ff9]
  - @grinbox/shared@0.5.0

## 0.4.0

### Minor Changes

- cef8d03: The archive action takes an optional delay: a triage records a pending archive due that many
  seconds past the message's take-in, and grinbox performs it when it comes due. A message's read
  surfaces carry the standing pending archive, so what a re-triage would cancel is visible before it
  fires.

  The poll, digest, and pending-archive schedulers now wake on one heartbeat. The deployment sets it
  with `GRINBOX_HEARTBEAT_SECONDS`; `GRINBOX_POLL_SCHEDULER_TICK_SECONDS` and
  `GRINBOX_DIGEST_SCHEDULER_TICK_SECONDS` are no longer read.

### Patch Changes

- Updated dependencies [cef8d03]
  - @grinbox/shared@0.4.0

## 0.3.0

### Minor Changes

- 34b3626: Notification kinds and cooldowns, the digest's second rendition, and money in display form (grinbox 009).

  - A notify operator may name a notification kind; the user sets a per-kind minimum interval
    (whole seconds) from the new cooldown settings surface, and a push inside the interval is
    suppressed — recorded as its own `resource_op_suppressed` outcome naming the push it
    deferred to, resolvable across messages. Cooldown changes write the change log.
  - A digest is delivered as one mail in two renditions: the plain text as before, plus a
    self-contained rich rendition (escaped throughout, translucent colouring only, threshold
    marks styled rather than suffixed). The send operation takes the optional rich rendition;
    a backend without alternatives sends plain text alone.
  - Extracted money values render in display form — `$195.03`, `CHF 1,234.56` — in digests and
    everywhere the interface shows a money-typed tag, from one shared formatter; stored values
    and threshold inputs stay in the normalized form.

### Patch Changes

- Updated dependencies [34b3626]
  - @grinbox/shared@0.3.0

## 0.2.2

### Patch Changes

- aa1c6a8: fix(deps): update all non-major dependencies
- e903659: fix(deps): update dependency googleapis to v173
  - @grinbox/shared@0.2.2

## 0.2.1

### Patch Changes

- 633a769: fix(deps): update dependency croner to v10
  - @grinbox/shared@0.2.1

## 0.2.0

### Minor Changes

- 9418bfe: Double the seeded cap on model calls to 100 per ten minutes, and bring the startup reconcile into line with it: a seeded cap whose bound this release has changed now moves to the shipped value instead of keeping whatever was first written. The user's own caps are a different origin and are untouched.

### Patch Changes

- Updated dependencies [9418bfe]
  - @grinbox/shared@0.2.0

## 0.1.0

### Minor Changes

- 18b1bba: Port grinbox's daemon into the workspace and fix the eight defects the capture audit found, including a digest that dropped covered mail and seeded caps a user could remove. The daemon builds a deployable bundle for its release, which the deployment fetches by version.

### Patch Changes

- 8f9cd10: fix(deps): update dependency @hono/node-server to v2 [security]
- Updated dependencies [18b1bba]
- Updated dependencies [18b1bba]
  - @grinbox/shared@0.1.0
