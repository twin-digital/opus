const COPY_NOTE = 'A copy of each code file stays in .wishem/replaced/.'
const PACKAGE_NOTE = 'A copy of each package file stays in .wishem/replaced/.'
const MODEL_NOTE = 'The model changes get no copy.'

const PACKAGE_FILES = ['workbench/package.json', 'product/package.json', 'pnpm-lock.yaml']

const isPackageFile = (item: string): boolean => PACKAGE_FILES.includes(item)

const isCodePath = (item: string): boolean => item.startsWith('workbench: ') || item.startsWith('product: ')

const isPackagesItem = (item: string): boolean => item.startsWith('the packages of the ')

/**
 * Whether an item is a path: a code file or a package file. A path item shows each time.
 */
export const isPathItem = (item: string): boolean => isCodePath(item) || isPackageFile(item)

/**
 * The notes for the items of an undo check. A code path gives the note of the code copies. A package file gives the
 * note of the package copies. An item that is not a path, not `the product constructs`, and not `the packages of the
 * <side>` gives the note of the model changes.
 */
export const copyNotes = (items: readonly string[]): string[] => {
  const notes: string[] = []
  if (items.some(isCodePath)) {
    notes.push(COPY_NOTE)
  }
  if (items.some(isPackageFile)) {
    notes.push(PACKAGE_NOTE)
  }
  if (items.some((item) => !isPathItem(item) && item !== 'the product constructs' && !isPackagesItem(item))) {
    notes.push(MODEL_NOTE)
  }
  return notes
}
