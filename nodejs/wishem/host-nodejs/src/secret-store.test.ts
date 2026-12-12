import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createSecretStore, SecretStoreError, secretValueProblem, userSecretReader } from './secret-store.js'

const posix = process.platform !== 'win32'
const VALUE_RULE = 'A secret value has 8 to 4096 characters and no line break or control character.'
const FORM = 'the form is not { "version": 1, "secrets": { ... } }'
const KEY_A = 'fake-key-5f2c'
const KEY_B = 'fake-key-7a91'
const KEY_C = 'fake-key-9b03'

let folder: string
let file: string

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wishem-secrets-'))
  file = path.join(folder, 'store', 'secrets.json')
})

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true })
})

const writeFile = (text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
}

const mode = (target: string) => fs.statSync(target).mode & 0o777
const temporaryFiles = () => fs.readdirSync(path.dirname(file)).filter((name) => name.endsWith('.tmp'))
const failure = async (action: Promise<unknown>) => {
  try {
    await action
  } catch (error) {
    expect(error).toBeInstanceOf(SecretStoreError)
    return (error as Error).message
  }
  throw new Error('The call did not fail.')
}

describe('secretValueProblem', () => {
  it('accepts 8 to 4096 characters, with spaces', () => {
    expect(secretValueProblem(KEY_A)).toBeUndefined()
    expect(secretValueProblem('a'.repeat(8))).toBeUndefined()
    expect(secretValueProblem('a'.repeat(4096))).toBeUndefined()
    expect(secretValueProblem('  a b c  ')).toBeUndefined()
  })

  it.each([
    ['too short', 'a'.repeat(7)],
    ['too long', 'a'.repeat(4097)],
    ['a line break', 'fake-key\n5f2c'],
    ['a tab', 'fake-key\t5f2c'],
    ['U+0000', 'fake-key\u00005f2c'],
    ['U+007F', 'fake-key\u007f5f2c'],
    ['not text', 12345678],
    ['U+0080', 'fake-key\u00805f2c'],
    ['U+009F', 'fake-key\u009f5f2c'],
    ['U+2028', 'fake-key\u20285f2c'],
    ['U+2029', 'fake-key\u20295f2c'],
    ['a lone surrogate U+D800', 'fake-key\ud8005f2c'],
  ])('refuses %s', (_name, value) => {
    expect(secretValueProblem(value)).toBe(VALUE_RULE)
  })
})

describe('the secret store', () => {
  it('holds no secret and writes no file when the file is missing', async () => {
    const store = createSecretStore({ file })
    expect(store.file).toBe(file)
    expect(await store.names()).toEqual([])
    expect(await store.get(['fake-image'])).toEqual({})
    expect(fs.existsSync(path.dirname(file))).toBe(false)
  })

  it('gives the names in sorted order', async () => {
    writeFile(JSON.stringify({ version: 1, secrets: { 'retro-diffusion': KEY_B, 'fake-image': KEY_A } }))
    expect(await createSecretStore({ file }).names()).toEqual(['fake-image', 'retro-diffusion'])
  })

  it('gives a value only for a name that the caller reads', async () => {
    writeFile(JSON.stringify({ version: 1, secrets: { 'retro-diffusion': KEY_B, 'fake-image': KEY_A } }))
    const store = createSecretStore({ file })
    expect(await store.get(['fake-image', 'other'])).toEqual({ 'fake-image': KEY_A })
    expect(await store.get([])).toEqual({})
  })

  it('writes the file in the form of the spec', async () => {
    const store = createSecretStore({ file })
    await store.set('retro-diffusion', KEY_B)
    await store.set('fake-image', KEY_A)
    expect(fs.readFileSync(file, 'utf8')).toBe(
      `${JSON.stringify({ version: 1, secrets: { 'fake-image': KEY_A, 'retro-diffusion': KEY_B } }, null, 2)}\n`,
    )
    expect(await store.names()).toEqual(['fake-image', 'retro-diffusion'])
  })

  it('replaces a value', async () => {
    const store = createSecretStore({ file })
    await store.set('fake-image', KEY_A)
    await store.set('fake-image', KEY_B)
    expect(await store.get(['fake-image'])).toEqual({ 'fake-image': KEY_B })
  })

  it('removes a secret and tells whether it held it', async () => {
    const store = createSecretStore({ file })
    await store.set('fake-image', KEY_A)
    expect(await store.remove('fake-image')).toBe(true)
    expect(await store.names()).toEqual([])
    expect(fs.readFileSync(file, 'utf8')).not.toContain(KEY_A)
    expect(await store.remove('fake-image')).toBe(false)
  })

  it('does not write the file for a remove of a missing name', async () => {
    const store = createSecretStore({ file })
    expect(await store.remove('fake-image')).toBe(false)
    expect(fs.existsSync(file)).toBe(false)
  })

  it('refuses a short value and does not change the file', async () => {
    const store = createSecretStore({ file })
    await store.set('fake-image', KEY_A)
    const before = fs.readFileSync(file, 'utf8')
    expect(await failure(store.set('fake-image', 'abc'))).toBe(VALUE_RULE)
    expect(fs.readFileSync(file, 'utf8')).toBe(before)
  })

  it.each([
    ['U+0080', '\u0080'],
    ['U+009F', '\u009f'],
    ['U+2028', '\u2028'],
    ['U+2029', '\u2029'],
    ['a lone surrogate U+D800', '\ud800'],
  ])('refuses a value with %s and does not change the file', async (_name, character) => {
    const store = createSecretStore({ file })
    await store.set('fake-image', KEY_A)
    const before = fs.readFileSync(file, 'utf8')
    expect(await failure(store.set('fake-image', `fake-key${character}5f2c`))).toBe(VALUE_RULE)
    expect(fs.readFileSync(file, 'utf8')).toBe(before)
  })

  it('refuses a name that is not correct', async () => {
    const store = createSecretStore({ file })
    expect(await failure(store.set('Fake_Image', KEY_A))).toContain('is not correct')
    expect(fs.existsSync(file)).toBe(false)
  })

  it('keeps the spaces of a value', async () => {
    const store = createSecretStore({ file })
    await store.set('fake-image', ` ${KEY_A} `)
    expect(await store.get(['fake-image'])).toEqual({ 'fake-image': ` ${KEY_A} ` })
  })

  it('runs two sets with no wait and keeps both', async () => {
    const store = createSecretStore({ file })
    await Promise.all([store.set('a-key', KEY_A), store.set('b-key', KEY_B)])
    expect(await store.names()).toEqual(['a-key', 'b-key'])
  })

  it('runs a change after a failed change', async () => {
    const store = createSecretStore({ file })
    await expect(store.set('fake-image', 'abc')).rejects.toThrow(SecretStoreError)
    await store.set('fake-image', KEY_A)
    expect(await store.names()).toEqual(['fake-image'])
  })

  it('shows the earlier text to a second store while a set is held before the rename', async () => {
    await createSecretStore({ file }).set('fake-image', KEY_A)
    const reached = Promise.withResolvers<undefined>()
    const release = Promise.withResolvers<undefined>()
    const held = createSecretStore({
      file,
      beforeRename: async () => {
        reached.resolve(undefined)
        await release.promise
      },
    })
    const change = held.set('fake-image', KEY_B)
    await reached.promise
    const second = createSecretStore({ file })
    expect(await second.get(['fake-image'])).toEqual({ 'fake-image': KEY_A })
    const temporary = temporaryFiles()
    expect(temporary).toHaveLength(1)
    if (posix) {
      expect(mode(path.join(path.dirname(file), temporary[0]))).toBe(0o600)
    }
    release.resolve(undefined)
    await change
    expect(await second.get(['fake-image'])).toEqual({ 'fake-image': KEY_B })
    expect(temporaryFiles()).toEqual([])
  })

  it('leaves the earlier file and no temporary file when the write fails after the temporary file', async () => {
    const store = createSecretStore({ file })
    await store.set('fake-image', KEY_A)
    const before = fs.readFileSync(file, 'utf8')
    const failing = createSecretStore({
      file,
      beforeRename: () => Promise.reject(new Error('stop before the rename')),
    })
    await expect(failing.set('fake-image', KEY_B)).rejects.toThrow()
    expect(fs.readFileSync(file, 'utf8')).toBe(before)
    expect(temporaryFiles()).toEqual([])
  })

  it('fails with a fixed text when the folder of the file is a file', async () => {
    const blocker = path.join(folder, 'blocker')
    fs.writeFileSync(blocker, 'x')
    const store = createSecretStore({ file: path.join(blocker, 'secrets.json') })
    const text = await failure(store.set('fake-image', KEY_A))
    expect(text).toMatch(/^The secret store .* cannot be written \([A-Z]+\)\.$/)
    expect(text).not.toContain(KEY_A)
    expect(fs.readFileSync(blocker, 'utf8')).toBe('x')
    expect(fs.readdirSync(folder)).toEqual(['blocker'])
  })

  it('fails with a fixed text when the file cannot be read', async () => {
    fs.mkdirSync(file, { recursive: true })
    const text = await failure(createSecretStore({ file }).names())
    expect(text).toMatch(/^The secret store .* cannot be read \([A-Z]+\)\.$/)
  })

  // Windows has no POSIX modes.
  describe.skipIf(!posix)('modes', () => {
    it('makes the folder with 0700 and the file with 0600', async () => {
      await createSecretStore({ file }).set('fake-image', KEY_A)
      expect(mode(path.dirname(file))).toBe(0o700)
      expect(mode(file)).toBe(0o600)
    })

    it('writes 0600 over a file with 0644', async () => {
      writeFile(JSON.stringify({ version: 1, secrets: { 'fake-image': KEY_A } }))
      fs.chmodSync(file, 0o644)
      await createSecretStore({ file }).set('fake-image', KEY_B)
      expect(mode(file)).toBe(0o600)
    })
  })

  describe('a file that is not correct', () => {
    const prefix = () => `The secret store ${file} is not correct`

    it('gives the error with no part of the text when the text is not JSON', async () => {
      writeFile(`not json ${KEY_C}`)
      const text = await failure(createSecretStore({ file }).names())
      expect(text).toBe(`${prefix()}: the text is not valid JSON.`)
      expect(text).not.toContain(KEY_C)
    })

    it.each([
      ['a value that is not text', { version: 1, secrets: { 'fake-image': 7 } }],
      ['a name that breaks the rule', { version: 1, secrets: { Fake_Image: KEY_A } }],
      ['a short value', { version: 1, secrets: { 'fake-image': 'abc' } }],
      ['a wrong version', { version: 2, secrets: {} }],
      ['no secrets', { version: 1 }],
      ['an array', [KEY_A]],
      ['a list of secrets', { version: 1, secrets: [KEY_A] }],
      ['an extra key', { version: 1, secrets: {}, note: KEY_A }],
    ])('gives the form error for %s', async (_name, content) => {
      writeFile(JSON.stringify(content))
      const text = await failure(createSecretStore({ file }).names())
      expect(text).toBe(`${prefix()}: ${FORM}.`)
      expect(text).not.toContain(KEY_A)
    })

    it('gives the form error for a value with a line separator, with no part of the value', async () => {
      writeFile(JSON.stringify({ version: 1, secrets: { 'fake-image': 'fake-key\u20285f2c' } }))
      const text = await failure(createSecretStore({ file }).names())
      expect(text).toBe(`${prefix()}: ${FORM}.`)
      expect(text).not.toContain('fake-key')
    })

    it('fails each read and each change, and does not write the file', async () => {
      writeFile('{ "version": 1, "secrets": { "fake-image": 7 } }')
      const before = fs.readFileSync(file, 'utf8')
      const store = createSecretStore({ file })
      await failure(store.names())
      await failure(store.get(['fake-image']))
      await failure(store.set('other-key', KEY_A))
      await failure(store.remove('fake-image'))
      expect(fs.readFileSync(file, 'utf8')).toBe(before)
      expect(fs.readdirSync(path.dirname(file))).toEqual(['secrets.json'])
    })

    it('reads the file again after a person corrects it', async () => {
      writeFile('not json')
      const store = createSecretStore({ file })
      await failure(store.names())
      writeFile(JSON.stringify({ version: 1, secrets: { 'fake-image': KEY_A } }))
      expect(await store.names()).toEqual(['fake-image'])
    })
  })
})

describe('userSecretReader', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  // Each store also holds a secret that no call asks for.
  const storeText = (value: string) =>
    JSON.stringify({ version: 1, secrets: { 'fake-image': value, 'retro-diffusion': KEY_C } })

  it('finds the file of WISHEM_SECRETS_FILE at its first call only, and gives the values of that file', async () => {
    const other = path.join(folder, 'other.json')
    fs.writeFileSync(other, storeText(KEY_C))
    writeFile(storeText(KEY_A))
    const env: NodeJS.ProcessEnv = { WISHEM_SECRETS_FILE: other }
    const read = userSecretReader(env)
    env.WISHEM_SECRETS_FILE = file
    expect(await read(['fake-image', 'other'])).toEqual({ 'fake-image': KEY_A })

    env.WISHEM_SECRETS_FILE = other
    writeFile(storeText(KEY_B))
    expect(await read(['fake-image'])).toEqual({ 'fake-image': KEY_B })
  })

  it('rejects a relative path at the call, not at its creation, and finds the file at a later call', async () => {
    const env: NodeJS.ProcessEnv = { WISHEM_SECRETS_FILE: 'secrets.json' }
    const read = userSecretReader(env)
    expect(await failure(read(['fake-image']))).toBe('WISHEM_SECRETS_FILE must be an absolute path.')

    writeFile(storeText(KEY_A))
    env.WISHEM_SECRETS_FILE = file
    expect(await read(['fake-image'])).toEqual({ 'fake-image': KEY_A })
  })

  it('reads the environment of the process by default', async () => {
    writeFile(storeText(KEY_A))
    vi.stubEnv('WISHEM_SECRETS_FILE', file)
    expect(await userSecretReader()(['fake-image'])).toEqual({ 'fake-image': KEY_A })
  })
})
