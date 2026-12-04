const COPY_NOTE = 'A copy of each code file stays in .wishem/replaced/.'
const MODEL_NOTE = 'The model changes get no copy.'

const isPathItem = (item: string): boolean => item.startsWith('workbench: ') || item.startsWith('product: ')

/**
 * The notes for the items of an undo check. A path item gives the note of the copies. An item that is not a path
 * and is not `the product constructs` gives the note of the model changes.
 */
export const copyNotes = (items: readonly string[]): string[] => {
  const notes: string[] = []
  if (items.some(isPathItem)) {
    notes.push(COPY_NOTE)
  }
  if (items.some((item) => !isPathItem(item) && item !== 'the product constructs')) {
    notes.push(MODEL_NOTE)
  }
  return notes
}
