import { describe, expect, it } from 'vitest'

import { SecretStoreError, secretStoreFile } from './secret-store.js'

describe('secretStoreFile', () => {
  it('gives ~/.config/wishem/secrets.json on Linux', () => {
    expect(secretStoreFile({}, '/home/ada', 'linux')).toBe('/home/ada/.config/wishem/secrets.json')
  })

  it('uses an absolute XDG_CONFIG_HOME', () => {
    expect(secretStoreFile({ XDG_CONFIG_HOME: '/home/ada/cfg' }, '/home/ada', 'linux')).toBe(
      '/home/ada/cfg/wishem/secrets.json',
    )
  })

  it('ignores a relative or empty XDG_CONFIG_HOME', () => {
    expect(secretStoreFile({ XDG_CONFIG_HOME: 'cfg' }, '/home/ada', 'linux')).toBe(
      '/home/ada/.config/wishem/secrets.json',
    )
    expect(secretStoreFile({ XDG_CONFIG_HOME: '' }, '/home/ada', 'linux')).toBe('/home/ada/.config/wishem/secrets.json')
  })

  it('uses WISHEM_SECRETS_FILE first', () => {
    expect(
      secretStoreFile(
        { WISHEM_SECRETS_FILE: '/tmp/w950/secrets.json', XDG_CONFIG_HOME: '/home/ada/cfg' },
        '/home/ada',
        'linux',
      ),
    ).toBe('/tmp/w950/secrets.json')
  })

  it('counts an empty WISHEM_SECRETS_FILE as not set', () => {
    expect(secretStoreFile({ WISHEM_SECRETS_FILE: '' }, '/home/ada', 'linux')).toBe(
      '/home/ada/.config/wishem/secrets.json',
    )
  })

  it('refuses a relative WISHEM_SECRETS_FILE', () => {
    const attempt = () => secretStoreFile({ WISHEM_SECRETS_FILE: 'secrets.json' }, '/home/ada', 'linux')
    expect(attempt).toThrow(SecretStoreError)
    expect(attempt).toThrow('WISHEM_SECRETS_FILE must be an absolute path.')
  })

  it('uses APPDATA on Windows', () => {
    expect(secretStoreFile({ APPDATA: 'C:\\Users\\ada\\AppData\\Roaming' }, 'C:\\Users\\ada', 'win32')).toBe(
      'C:\\Users\\ada\\AppData\\Roaming\\wishem\\secrets.json',
    )
  })

  it('uses the home folder on Windows with no APPDATA', () => {
    expect(secretStoreFile({}, 'C:\\Users\\ada', 'win32')).toBe(
      'C:\\Users\\ada\\AppData\\Roaming\\wishem\\secrets.json',
    )
  })

  it('accepts an absolute Windows path in WISHEM_SECRETS_FILE', () => {
    expect(secretStoreFile({ WISHEM_SECRETS_FILE: 'D:\\w950\\secrets.json' }, 'C:\\Users\\ada', 'win32')).toBe(
      'D:\\w950\\secrets.json',
    )
  })
})
