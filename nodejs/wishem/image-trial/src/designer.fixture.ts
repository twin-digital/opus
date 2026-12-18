/**
 * The stream-json lines of a designer agent. The refusal text, the missing-file text, and the shape of the `result`
 * line come from one real call of Claude Code 2.1.347 (model `haiku`, `--setting-sources ""`, a deny rule on a PNG
 * file). The image result and the list result use the documented content formats; the real call did not make them.
 */

/**
 * The text of a tool result for a Read that a deny rule refuses.
 */
export const REFUSED_TEXT =
  '<tool_use_error>File is in a directory that is denied by your permission settings.</tool_use_error>'

/**
 * The text of a tool result for a Read of a file that does not exist.
 */
export const MISSING_TEXT = 'File does not exist. Note: your current working directory is /t/run/work.'

const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

/**
 * An `assistant` line with one `Read` call.
 */
export const readCallLine = (id: string, file: string): string =>
  JSON.stringify({
    type: 'assistant',
    message: {
      role: 'assistant',
      content: [{ type: 'tool_use', id, name: 'Read', input: { file_path: file }, caller: { type: 'direct' } }],
    },
  })

/**
 * An `assistant` line with one call of a tool that is not `Read`.
 */
export const bashCallLine = (id: string, command: string): string =>
  JSON.stringify({
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] },
  })

const resultLine = (id: string, content: unknown, error: boolean): string =>
  JSON.stringify({
    type: 'user',
    message: {
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: id, content, ...(error ? { is_error: true } : {}) }],
    },
  })

/**
 * A `user` line: the Read gave a picture.
 */
export const imageResultLine = (id: string): string =>
  resultLine(id, [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: PNG_1X1 } }], false)

/**
 * A `user` line: the settings refused the Read, the result is a text.
 */
export const refusedTextLine = (id: string): string => resultLine(id, REFUSED_TEXT, true)

/**
 * A `user` line: the settings refused the Read, the result is a list of text parts.
 */
export const refusedListLine = (id: string): string =>
  resultLine(
    id,
    [
      { type: 'text', text: 'Permission to read this file' },
      { type: 'text', text: 'has been denied.' },
    ],
    true,
  )

/**
 * A `user` line: the file does not exist.
 */
export const missingResultLine = (id: string): string => resultLine(id, MISSING_TEXT, true)

/**
 * A `user` line: a Bash call ended with exit code 0.
 */
export const bashOkLine = (id: string, text = 'ok'): string => resultLine(id, text, false)

/**
 * A `user` line: a Bash call ended with a non-zero exit code (an error result).
 */
export const bashFailedLine = (id: string, code = 1): string =>
  resultLine(id, `Exit code ${String(code)}\nfailed`, true)

/**
 * A `user` line with an error of a Bash call that holds a word of a refusal.
 */
export const bashDeniedLine = (id: string): string => resultLine(id, REFUSED_TEXT, true)

/**
 * The `result` line of a call with the refusals in `permission_denials`.
 */
export const finalLine = (denials: readonly { id: string; file: string; tool?: string }[]): string =>
  JSON.stringify({
    type: 'result',
    subtype: 'success',
    is_error: false,
    permission_denials: denials.map(({ id, file, tool }) => ({
      tool_name: tool ?? 'Read',
      tool_use_id: id,
      tool_input: { file_path: file },
    })),
  })

/**
 * The `result` line of a call with the last answer text. It has no refusal.
 */
export const answerLine = (text: string): string =>
  JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: text, permission_denials: [] })

/**
 * A fake Claude command for tests: a Node.js script. `FAKE_CLAUDE_BEHAVIOR` (JSON) gives its behavior:
 * `record` (a file for the arguments, the standard input, the working folder, the environment, and the pid),
 * `commandRecord` and `commandLines` (the same for a call whose input holds `wishem-driver --help`: the command probe
 * of the preflight), `child` (a file for the pid of a child in the same process group), `ignoreTerm`, `waitBefore` (a file that the test
 * makes to release the lines: the hold point), `lines` (the lines for the standard output), `hold` (stays alive until
 * killed), and `code`.
 */
export const FAKE_CLAUDE = `#!/usr/bin/env node
const { readFileSync, writeFileSync, existsSync } = require('node:fs')
const { spawn } = require('node:child_process')
const behavior = JSON.parse(process.env.FAKE_CLAUDE_BEHAVIOR ?? '{}')
const input = readFileSync(0, 'utf8')
const env = {}
for (const name of ['WISHEM_DRIVER_PROJECT', 'WISHEM_IMAGE_TRIAL_OPERATOR', 'WISHEM_SECRETS_FILE', 'WISHEM_JUDGE_CRITERIA']) {
  env[name] = process.env[name] ?? null
}
const commands = input.includes('wishem-driver --help')
const recordFile = commands ? behavior.commandRecord : behavior.record
if (recordFile !== undefined) {
  writeFileSync(recordFile, JSON.stringify({ args: process.argv.slice(2), input, cwd: process.cwd(), env, pid: process.pid }))
}
if (behavior.ignoreTerm) process.on('SIGTERM', () => undefined)
if (behavior.child !== undefined) {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => undefined, 1000)'], { stdio: 'ignore' })
  child.unref()
  writeFileSync(behavior.child, String(child.pid))
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
;(async () => {
  while (behavior.waitBefore !== undefined && !existsSync(behavior.waitBefore)) await sleep(25)
  for (const line of (commands ? behavior.commandLines : behavior.lines) ?? []) process.stdout.write(line + '\\n')
  if (behavior.hold) {
    setInterval(() => undefined, 1000)
    return
  }
  process.exitCode = behavior.code ?? 0
})()
`
