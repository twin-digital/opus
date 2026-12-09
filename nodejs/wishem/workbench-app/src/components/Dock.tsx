import { Tabs } from '@thrashplay/wishem-ui'
import type { ReactNode } from 'react'

export interface DockTab {
  id: string
  label: string
  /**
   * Shows after the label, inside the tab.
   */
  after?: ReactNode
  panel: ReactNode
}

export interface DockProps {
  tabs: readonly DockTab[]
  /**
   * The id of the selected tab.
   */
  selected: string
  onSelect: (id: string) => void
}

const SLOT = [
  'flex min-h-0 flex-1 flex-col px-4',
  '[&>div]:flex [&>div]:min-h-0 [&>div]:flex-1 [&>div]:flex-col',
  '[&>div>[role=tabpanel]]:flex [&>div>[role=tabpanel]]:min-h-0 [&>div>[role=tabpanel]]:flex-1 [&>div>[role=tabpanel]]:flex-col [&>div>[role=tabpanel]]:pb-3 [&>div>[role=tabpanel]]:pt-2',
].join(' ')

/**
 * The frame below the main area: the tab list `Dock` and the panel of each tab. Each panel stays mounted. The frame
 * keeps the maximum height `--dock-max-height`, and a panel scrolls inside it.
 */
export const Dock = ({ tabs, selected, onSelect }: DockProps) => (
  <div className='flex max-h-(--dock-max-height) flex-col overflow-hidden border-t border-line bg-surface'>
    <div className={SLOT}>
      <Tabs
        label='Dock'
        items={tabs.map(({ id, label, after }) => ({ id, label, ...(after === undefined ? {} : { after }) }))}
        selected={selected}
        onSelect={onSelect}
        panels={Object.fromEntries(tabs.map((tab) => [tab.id, tab.panel]))}
      />
    </div>
  </div>
)
