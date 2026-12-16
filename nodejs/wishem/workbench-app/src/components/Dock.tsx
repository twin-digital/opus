import { Button, Tabs } from '@thrashplay/wishem-ui'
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
  /**
   * Called with the id of the tab that a person selects. The dock opens first when it is folded.
   */
  onSelect: (id: string) => void
  folded: boolean
  onFold: (folded: boolean) => void
  /**
   * Pixels. No value: the maximum height `--dock-max-height`.
   */
  height?: number
}

const SLOT = [
  'flex min-h-0 flex-1 flex-col px-4',
  '[&>div]:flex [&>div]:min-h-0 [&>div]:flex-1 [&>div]:flex-col',
  '[&>div>[role=tablist]]:shrink-0 [&>div>[role=tablist]]:pr-24',
].join(' ')

const PANELS_OPEN =
  '[&>div>[role=tabpanel]]:flex [&>div>[role=tabpanel]]:min-h-0 [&>div>[role=tabpanel]]:flex-1 [&>div>[role=tabpanel]]:flex-col [&>div>[role=tabpanel]]:pb-3 [&>div>[role=tabpanel]]:pt-2'

const PANELS_FOLDED = '[&>div>[role=tabpanel]]:hidden'

/**
 * The frame below the main area: the tab list `Dock` and the panel of each tab. Each panel stays mounted. Without
 * `height`, the frame keeps the maximum height `--dock-max-height`, and a panel scrolls inside it. A folded dock shows
 * only the tab line and the button `Open dock`. A selection of a tab opens a folded dock.
 */
export const Dock = ({ tabs, selected, onSelect, folded, onFold, height }: DockProps) => (
  <div
    className={`relative flex flex-col overflow-hidden border-t border-line bg-surface ${
      height === undefined || folded ? 'max-h-(--dock-max-height)' : ''
    }`}
    {...(height === undefined || folded ? {} : { style: { height } })}
  >
    <div className={`${SLOT} ${folded ? PANELS_FOLDED : PANELS_OPEN}`} data-folded={folded ? '' : undefined}>
      <Tabs
        label='Dock'
        items={tabs.map(({ id, label, after }) => ({ id, label, ...(after === undefined ? {} : { after }) }))}
        selected={selected}
        onSelect={(id) => {
          if (folded) {
            onFold(false)
          }
          onSelect(id)
        }}
        panels={Object.fromEntries(tabs.map((tab) => [tab.id, tab.panel]))}
      />
    </div>
    <div className='absolute top-1 right-4'>
      <Button
        variant='quiet'
        aria-expanded={!folded}
        onClick={() => {
          onFold(!folded)
        }}
      >
        {folded ? 'Open dock' : 'Fold dock'}
      </Button>
    </div>
  </div>
)
