// The code mark of a script with a stored wish comes from the text of the script, so the comment rules do not run on the scripts.
export default [
  {
    files: ['scripts/**'],
    rules: { 'wishem/multiline-doc-comment': 'off', 'wishem/one-line-comment': 'off' },
  },
]
