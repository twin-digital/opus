import { describe, expect, it } from 'vitest'
import { runCli } from './cli.js'

const run = async (argv: string[]) => {
  let out = ''
  let err = ''
  const code = await runCli(argv, {
    out: (text) => {
      out += text
    },
    err: (text) => {
      err += text
    },
  })
  return { code, out, err }
}

describe('runCli', () => {
  it('prints the usage and exits with 1 for no command', async () => {
    const result = await run([])
    expect(result.code).toBe(1)
    expect(result.err).toContain('wishem-driver: no command')
    expect(result.err).toContain('wishem-driver open <project>')
  })

  it('prints the usage and exits with 1 for a bad option', async () => {
    const result = await run(['wait-reply', '--timeout', '0'])
    expect(result.code).toBe(1)
    expect(result.err).toContain('--timeout is not a positive number: 0')
    expect(result.err).toContain('wishem-driver wait-reply')
  })

  it.each(['open p', 'wish hi', 'wait-reply', 'click Go', 'key a', 'shot a.png', 'state', 'close'])(
    'runs %s as a stub with exit code 1',
    async (line) => {
      const result = await run(line.split(' '))
      expect(result.code).toBe(1)
      expect(result.err).toBe(`${line.split(' ')[0]}: not implemented\n`)
    },
  )
})
