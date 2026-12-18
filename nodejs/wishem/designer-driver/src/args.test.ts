import { describe, expect, it } from 'vitest'
import { parseCommand, UsageError } from './args.js'

const usageError = (argv: string[]) => {
  try {
    parseCommand(argv)
  } catch (error) {
    if (error instanceof UsageError) {
      return error.message
    }
    throw error
  }
  return undefined
}

describe('parseCommand', () => {
  it('parses open with its defaults', () => {
    expect(parseCommand(['open', '/work/copy'])).toEqual({
      command: 'open',
      project: '/work/copy',
      width: 1500,
      startLimit: 180,
    })
  })

  it('parses each option of open', () => {
    expect(
      parseCommand([
        'open',
        'copy',
        '--wishem',
        'node w.js',
        '--port',
        '5000',
        '--hub-port',
        '5001',
        '--width',
        '1200',
        '--start-limit',
        '60',
      ]),
    ).toEqual({
      command: 'open',
      project: 'copy',
      wishem: 'node w.js',
      port: 5000,
      hubPort: 5001,
      width: 1200,
      startLimit: 60,
    })
  })

  it('parses --work of open', () => {
    expect(parseCommand(['open', 'copy', '--work', 'run/work'])).toEqual({
      command: 'open',
      project: 'copy',
      work: 'run/work',
      width: 1500,
      startLimit: 180,
    })
  })

  it('parses wish with the text as one argument and --project', () => {
    expect(parseCommand(['wish', 'add a slime', '--project', 'p'])).toEqual({
      command: 'wish',
      text: 'add a slime',
      project: 'p',
    })
  })

  it('parses wait-reply with the default and a given timeout', () => {
    expect(parseCommand(['wait-reply'])).toEqual({ command: 'wait-reply', timeout: 900 })
    expect(parseCommand(['wait-reply', '--timeout', '2.5', '--project', 'p'])).toEqual({
      command: 'wait-reply',
      timeout: 2.5,
      project: 'p',
    })
  })

  it('parses click with --in', () => {
    expect(parseCommand(['click', 'Play'])).toEqual({ command: 'click', label: 'Play' })
    expect(parseCommand(['click', 'Play', '--in', 'Stage'])).toEqual({ command: 'click', label: 'Play', in: 'Stage' })
  })

  it('parses key with --hold', () => {
    expect(parseCommand(['key', 'ArrowRight'])).toEqual({ command: 'key', key: 'ArrowRight' })
    expect(parseCommand(['key', 'ArrowRight', '--hold', '300'])).toEqual({
      command: 'key',
      key: 'ArrowRight',
      hold: 300,
    })
  })

  it('parses shot, state, and close', () => {
    expect(parseCommand(['shot', 'a.png'])).toEqual({ command: 'shot', file: 'a.png' })
    expect(parseCommand(['state', '--project', 'p'])).toEqual({ command: 'state', project: 'p' })
    expect(parseCommand(['close'])).toEqual({ command: 'close' })
  })

  it('refuses no command and an unknown command', () => {
    expect(usageError([])).toBe('no command')
    expect(usageError(['fly'])).toBe('unknown command: fly')
  })

  it('refuses a missing argument of a command', () => {
    expect(usageError(['open'])).toBe('open needs a project')
    expect(usageError(['wish'])).toBe('wish needs the text of the wish')
    expect(usageError(['click'])).toBe('click needs a label')
    expect(usageError(['key'])).toBe('key needs a key')
    expect(usageError(['shot'])).toBe('shot needs a file')
  })

  it('refuses an extra argument and an unknown option', () => {
    expect(usageError(['state', 'extra'])).toMatch(/unexpected argument/)
    expect(usageError(['state', '--bogus'])).toMatch(/--bogus/)
  })

  it('names the value of a --timeout that is not positive', () => {
    expect(usageError(['wait-reply', '--timeout', '0'])).toBe('--timeout is not a positive number: 0')
  })

  it.each(['0', '-5', 'abc', '', 'NaN', 'Infinity'])('refuses a --timeout of %j', (value) => {
    expect(usageError(['wait-reply', '--timeout', value])).toMatch(/--timeout/)
  })

  it('refuses an option that is not a positive number or not a port', () => {
    expect(usageError(['open', 'p', '--width', '0'])).toMatch(/--width/)
    expect(usageError(['open', 'p', '--start-limit', 'x'])).toMatch(/--start-limit/)
    expect(usageError(['open', 'p', '--port', '70000'])).toMatch(/--port/)
    expect(usageError(['open', 'p', '--hub-port', '1.5'])).toMatch(/--hub-port/)
    expect(usageError(['key', 'a', '--hold', '-1'])).toMatch(/--hold/)
  })
})

describe('parseCommand fill and controls', () => {
  it('parses fill with a label, a value, and --in', () => {
    expect(parseCommand(['fill', 'Name', 'Bob'])).toEqual({ command: 'fill', label: 'Name', value: 'Bob' })
    expect(parseCommand(['fill', 'Name', '', '--in', 'Panel'])).toEqual({
      command: 'fill',
      label: 'Name',
      value: '',
      in: 'Panel',
    })
  })

  it('refuses a fill with no value or with an extra argument', () => {
    expect(() => parseCommand(['fill'])).toThrow('fill needs a label and a value')
    expect(() => parseCommand(['fill', 'Name'])).toThrow('fill needs a label and a value')
    expect(() => parseCommand(['fill', 'Name', 'a', 'b'])).toThrow('unexpected argument: b')
  })

  it('parses controls with --in and --project', () => {
    expect(parseCommand(['controls'])).toEqual({ command: 'controls' })
    expect(parseCommand(['controls', '--in', 'Panel', '--project', '/p'])).toEqual({
      command: 'controls',
      in: 'Panel',
      project: '/p',
    })
    expect(() => parseCommand(['controls', 'x'])).toThrow('unexpected argument: x')
  })
})
