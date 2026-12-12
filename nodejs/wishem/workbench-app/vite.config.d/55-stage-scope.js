import { existsSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

// An installed workbench has `scripts/stage-scope.js`. A checkout has the `.ts` file.
const builtFile = new URL('../scripts/stage-scope.js', import.meta.url)
/** @type {typeof import('../src/components/stage-scope.ts')} */
// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- the type comes from the JSDoc above
const scopeModule = await import(
  existsSync(builtFile) ? builtFile.href : new URL('../src/components/stage-scope.ts', import.meta.url).href
)
const { scopeCssText, WORKBENCH_SCOPE } = scopeModule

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
