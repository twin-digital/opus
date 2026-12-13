// The files of the game window have no build step and no types of Electron, so they get the rules that need no types.
import tsLint from 'typescript-eslint'

export default [
  { files: ['shell/**/*.{cjs,mjs}'], ...tsLint.configs.disableTypeChecked },
  { files: ['shell/**/*.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
]
