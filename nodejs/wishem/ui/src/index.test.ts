import { describe, expect, it } from 'vitest'
import * as ui from './index.js'

describe('the barrel of @thrashplay/wishem-ui', () => {
  it('exports exactly the 20 general components and TaskStatus as values', () => {
    expect(Object.keys(ui).sort()).toEqual(
      [
        'Badge',
        'Button',
        'Callout',
        'Checkbox',
        'Divider',
        'Field',
        'Menu',
        'MenuButton',
        'Panel',
        'Quote',
        'Select',
        'Spinner',
        'Splitter',
        'Table',
        'Tabs',
        'TaskStatus',
        'TextArea',
        'TextInput',
        'ThemeScope',
        'Thumbnail',
        'ToggleButton',
        'ZeroState',
      ].sort(),
    )
  })
})
