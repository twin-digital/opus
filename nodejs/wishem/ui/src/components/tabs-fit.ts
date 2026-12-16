/**
 * The IDs of the tabs that show in the tab list, in their order. With less than each ID, the tab list needs the button
 * of the menu. The IDs of `keep` always show. The others show from the first one while they fit with the button.
 */
export const fitTabs = ({
  ids,
  widths,
  moreWidth,
  available,
  keep,
}: {
  ids: readonly string[]
  widths: ReadonlyMap<string, number>
  moreWidth: number
  available: number
  keep: ReadonlySet<string>
}): readonly string[] => {
  const widthOf = (id: string) => widths.get(id) ?? 0
  if (ids.reduce((sum, id) => sum + widthOf(id), 0) <= available) {
    return ids
  }
  const shown = new Set(ids.filter((id) => keep.has(id)))
  let used = moreWidth + [...shown].reduce((sum, id) => sum + widthOf(id), 0)
  for (const id of ids.filter((other) => !keep.has(other))) {
    used += widthOf(id)
    if (used > available) {
      break
    }
    shown.add(id)
  }
  return ids.filter((id) => shown.has(id))
}
