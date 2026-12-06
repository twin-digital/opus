import { describe, expect, it } from 'vitest'
import * as api from './index.js'

describe('the root entry', () => {
  it('gives the values of the contract of a script', () => {
    expect(Object.keys(api).sort()).toEqual(
      [
        'MAX_SECRETS',
        'SCRIPT_EVENTS',
        'SCRIPT_RESERVED_PROP_NAMES',
        'SEND_INPUT',
        'STORED_WISH_LIMIT',
        'ScriptError',
        'changedScripts',
        'checkScripts',
        'createLookups',
        'codeMark',
        'createRandom',
        'errorText',
        'isCustomEventName',
        'packageImports',
        'packageNameOf',
        'parseScriptSidecar',
        'parseSecretNames',
        'parseStoredWish',
        'wishCodeMark',
      ].sort(),
    )
  })

  it('gives the reserved prop names', () => {
    expect([...api.SCRIPT_RESERVED_PROP_NAMES]).toEqual(['through'])
  })
})
