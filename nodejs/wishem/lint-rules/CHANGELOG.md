# @thrashplay/wishem-lint-rules

## 0.1.0

### Minor Changes

- f701cbb: New package: the ESLint rules of Wishem, with the config fragment that turns them on for a package.
- f701cbb: The rule `wishem/multiline-doc-comment` reports a doc comment on one line, and its fix writes the comment on three lines.
- f701cbb: The rule `wishem/one-line-comment` reports an inline comment of more than one line.
- f701cbb: The rule `wishem/no-fixed-wait` reports a wait of a fixed time in a test file.
- f701cbb: The rule `wishem/limits-fit-timeout` reports a time limit of a wait that is not less than the test timeout, and a test whose time limits add up to the timeout or more.
