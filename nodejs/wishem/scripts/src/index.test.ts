import { describe, expect, expectTypeOf, it } from 'vitest'
import * as api from './index.js'
import type { ResultAsset, ResultAssetComponent, TaskResult } from './index.js'

describe('the root entry', () => {
  it('gives the values of the contract of a script', () => {
    expect(Object.keys(api).sort()).toEqual(
      [
        'EVENT_VALUE_LIMITS',
        'MAX_SECRETS',
        'ModelCommandError',
        'SCRIPT_EVENTS',
        'SCRIPT_RESERVED_PROP_NAMES',
        'SEND_INPUT',
        'STORED_WISH_LIMIT',
        'TASK_MARK',
        'ScriptError',
        'changedScripts',
        'checkScripts',
        'createLookups',
        'codeHash',
        'codeMark',
        'createRandom',
        'criteriaMarkOf',
        'deniedPackage',
        'errorText',
        'eventValuesProblem',
        'isCustomEventName',
        'isTask',
        'packageImports',
        'packageNameOf',
        'parseScriptSidecar',
        'parseSecretNames',
        'parseStoredWish',
        'pictureFileName',
        'scrubNote',
        'task',
        'taskNames',
        'taskOptions',
        'taskWarnings',
        'wishCodeMark',
        'PIPELINE_NOTES',
        'RESERVED_NOTES',
        'STAGE_FIELDS',
        'stage',
        'stageMark',
      ].sort(),
    )
  })

  it('gives the reserved prop names', () => {
    expect([...api.SCRIPT_RESERVED_PROP_NAMES]).toEqual(['through', 'newAssets'])
  })

  it('gives the types of a task result', () => {
    expectTypeOf<ResultAsset['components']>().toEqualTypeOf<readonly ResultAssetComponent[]>()
    expectTypeOf<TaskResult<{ readonly title: string }>['newAssets']>().toEqualTypeOf<
      readonly ResultAsset[] | undefined
    >()
  })
})
