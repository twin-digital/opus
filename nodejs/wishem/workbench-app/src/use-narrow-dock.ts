import { useEffect, useState } from 'react'

const QUERY = '(max-width: 480px)'

const read = (): boolean => typeof matchMedia === 'function' && matchMedia(QUERY).matches

/**
 * True while the page is at most 480 px wide. The wish dock has the full page width, so this is the narrow dock.
 * Follows changes of the width.
 */
export const useNarrowDock = (): boolean => {
  const [narrow, setNarrow] = useState(read)

  useEffect(() => {
    if (typeof matchMedia !== 'function') {
      return
    }
    const query = matchMedia(QUERY)
    const update = () => {
      setNarrow(query.matches)
    }
    update()
    query.addEventListener('change', update)
    return () => {
      query.removeEventListener('change', update)
    }
  }, [])

  return narrow
}
