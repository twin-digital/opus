import { describe, expect, it } from 'vitest'
import * as api from './index.js'

describe('the root entry', () => {
  it('gives the values of the contract of a script', () => {
    expect(Object.keys(api).sort()).toEqual(
      [
        'EVENT_VALUE_LIMITS',
        'MAX_SECRETS',
        'SCRIPT_EVENTS',
        'SCRIPT_RESERVED_PROP_NAMES',
        'SEND_INPUT',
        'STORED_WISH_LIMIT',
        'TASK_MARK',
        'ScriptError',
        'changedScripts',
        'checkScripts',
        'createLookups',
        'codeMark',
        'createRandom',
        'errorText',
        'eventValuesProblem',
        'isCustomEventName',
        'isTask',
        'packageImports',
        'packageNameOf',
        'parseScriptSidecar',
        'parseSecretNames',
        'parseStoredWish',
        'task',
        'taskNames',
        'taskOptions',
        'taskWarnings',
        'wishCodeMark',
      ].sort(),
    )
  })

  it('gives the reserved prop names', () => {
    expect([...api.SCRIPT_RESERVED_PROP_NAMES]).toEqual(['through'])
  })
})
