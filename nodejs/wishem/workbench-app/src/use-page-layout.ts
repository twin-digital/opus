import { useCallback, useEffect, useRef, useState } from 'react'
import { readLayout, writeLayout, type PageLayout } from './layout-store.js'

const getStorage = (): Storage | undefined => {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

type LayoutChange = Partial<Omit<PageLayout, 'version'>>

/**
 * The layout of the page. Reads the record one time at the first draw and writes the full record after each change
 * that alters its JSON text. A field with the value `undefined` leaves the record.
 */
export const usePageLayout = (): readonly [PageLayout, (change: LayoutChange) => void] => {
  const [layout, setLayout] = useState(() => readLayout(getStorage()))
  const written = useRef(JSON.stringify(layout))

  useEffect(() => {
    const text = JSON.stringify(layout)
    if (text !== written.current) {
      written.current = text
      writeLayout(getStorage(), layout)
    }
  }, [layout])

  const change = useCallback((next: LayoutChange) => {
    setLayout((current) => {
      const merged = { ...current, ...next }
      if (merged.dockHeight === undefined) {
        delete merged.dockHeight
      }
      if (merged.panelWidth === undefined) {
        delete merged.panelWidth
      }
      if (!merged.images?.length) {
        delete merged.images
      }
      return merged
    })
  }, [])

  return [layout, change] as const
}
