const REMOVED = '[removed]'

const wordsOf = (text: string): string[] => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) as string[]

/**
 * Replaces each run of `minWords` or more consecutive words of the note that is also a run of consecutive words of the
 * criteria with `[removed]`. Words are runs of letters and digits, without case. The rest of the note stays.
 */
export const scrubNote = (note: string, criteria: string, minWords = 5): string => {
  const known = wordsOf(criteria)
  const grams = new Set<string>()
  for (let i = 0; i + minWords <= known.length; i += 1) {
    grams.add(known.slice(i, i + minWords).join(' '))
  }
  const found = [...note.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({
    word: m[0].toLowerCase(),
    start: m.index,
    end: m.index + m[0].length,
  }))
  const covered = found.map(() => false)
  for (let i = 0; i + minWords <= found.length; i += 1) {
    if (
      grams.has(
        found
          .slice(i, i + minWords)
          .map(({ word }) => word)
          .join(' '),
      )
    ) {
      covered.fill(true, i, i + minWords)
    }
  }
  let out = ''
  let at = 0
  let index = 0
  while (index < found.length) {
    if (!covered[index]) {
      index += 1
      continue
    }
    let last = index
    while (last + 1 < found.length && covered[last + 1]) {
      last += 1
    }
    out += note.slice(at, found[index].start) + REMOVED
    at = found[last].end
    index = last + 1
  }
  return out + note.slice(at)
}
