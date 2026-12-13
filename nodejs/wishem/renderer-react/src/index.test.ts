import { describe, expect, it } from 'vitest'
import * as root from './index.js'

describe('the root entry', () => {
  it('exports the renderer, the drawn entities, the table of views, the warnings, the sidecar, the names of props, the input map, the player input, and the stub of the tools', () => {
    expect(Object.keys(root).sort()).toEqual([
      'DEFAULT_DEAD_ZONE',
      'GAMEPAD_BUTTONS',
      'GAMEPAD_VALUE',
      'IDLE_TASK',
      'INPUT_MAP_SUFFIX',
      'KEY_NAMES',
      'REACT_KIND',
      'RESERVED_PROP_NAMES',
      'Renderer',
      'STICK_STEP',
      'ViewCollectionError',
      'actionValues',
      'attachPlayerInput',
      'axisValue',
      'browserFrames',
      'collectInputMaps',
      'collectViews',
      'describeWarning',
      'drawnEntities',
      'fieldName',
      'guardViews',
      'holdWarnings',
      'inputMapProblems',
      'isGuardedError',
      'isPropName',
      'mappedProps',
      'newPropMap',
      'parseSidecar',
      'propNames',
      'releasedValues',
      'reportUnguarded',
      'sendInput',
      'stickSteps',
      'stickValue',
      'stubViewTools',
      'usePlayerInput',
      'usesGamepad',
      'valueNames',
      'viewWarnings',
    ])
  })

  it('exports nothing of the generator', () => {
    expect(root).not.toHaveProperty('generateViewTypes')
    expect(root).not.toHaveProperty('renderViewTypes')
    expect(root).not.toHaveProperty('viewTypesLines')
  })
})
