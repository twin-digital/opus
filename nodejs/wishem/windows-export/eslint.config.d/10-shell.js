// The TypeScript projects of the repository hold no `.mjs` file, so this one gets the rules that need no types.
import tsLint from 'typescript-eslint'

export default [{ files: ['shell/**/*.mjs'], ...tsLint.configs.disableTypeChecked }]
