import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PORT } from '../run/product-process.js'

const text = readFileSync(join(import.meta.dirname, 'readme.txt'), 'utf8')

describe('the readme of a product build', () => {
  it('gives the command, the Node.js version, and the default port of the product', () => {
    expect(text).toContain('node run.mjs')
    expect(text).toContain('Node.js 24 or later')
    expect(text).toContain(`Default ${String(DEFAULT_PORT)}.`)
    expect(text).toContain(`http://127.0.0.1:${String(DEFAULT_PORT)}/`)
  })

  it.each(['--port <number>', '--paused', '--godot <path> [-- <godot argument>...]'])(
    'names the option %s of run.mjs',
    (option) => {
      expect(text).toContain(option)
    },
  )

  it('says how a build with a page starts and when the time pauses', () => {
    for (const phrase of [
      'the game waits for Start on the page',
      'Press Start on the page',
      'pauses the time when the last page closes',
      'With --godot, or with no page, the time runs at once',
    ]) {
      expect(text).toContain(phrase)
    }
  })

  it('names each file of a build', () => {
    for (const file of [
      'run.mjs',
      'construct.mjs',
      'model/',
      'product.json',
      'page/',
      'godot/product.pck',
      'NOTICE.txt',
      'THIRD-PARTY-NOTICES.txt',
    ]) {
      expect(text).toContain(file)
    }
  })

  it('says how the product stops and the limits of the start and the stop', () => {
    for (const phrase of [
      'Ctrl+C',
      'does not end in 5 seconds',
      'does not start in 20 seconds',
      'construct.mjs ends too',
    ]) {
      expect(text).toContain(phrase)
    }
  })

  it('says what a script can reach', () => {
    for (const phrase of [
      '--permission',
      '--allow-fs-read',
      'Node.js 25 or later',
      '--allow-net',
      'The network is not limited.',
      'A script is trusted code.',
    ]) {
      expect(text).toContain(phrase)
    }
  })

  it('says where a task of the build reads its secrets', () => {
    for (const phrase of [
      'Secrets:',
      '~/.config/wishem/secrets.json',
      '$XDG_CONFIG_HOME/wishem/secrets.json',
      '%APPDATA%\\wishem\\secrets.json',
      'WISHEM_SECRETS_FILE',
      'absolute path',
      'the store of the user who runs it',
      'The secret "<name>" is not in the secret store.',
      'the path of the store file in the task status',
    ]) {
      expect(text).toContain(phrase)
    }
  })
})
