import { realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { scopeCssText, WORKBENCH_SCOPE } from '../src/components/stage-scope.ts'

const themeFile = realpathSync(
  createRequire(fileURLToPath(new URL('../package.json', import.meta.url))).resolve('@thrashplay/wishem-ui/theme.css'),
)

/**
 * Puts the workbench CSS in the workbench scope, so that the views of the picture keep their own look.
 *
 * @type {import('vite').Plugin}
 */
const stageScopePlugin = {
  name: 'wishem-stage-scope',
  transform(code, id) {
    const file = id.split('?')[0] ?? ''
    let real
    try {
      real = realpathSync(file)
    } catch {
      return undefined
    }
    return real === themeFile ? { code: scopeCssText(code, WORKBENCH_SCOPE, true), map: null } : undefined
  },
}

export default { plugins: [stageScopePlugin] }
