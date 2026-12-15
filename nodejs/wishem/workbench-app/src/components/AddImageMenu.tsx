import { MenuButton } from '@thrashplay/wishem-ui'

export interface AddImageMenuProps {
  onFile: () => void
  onNew: () => void
  onGenerate: () => void
  /**
   * `Collect garbage of all images...`. With no value, the menu has no such item.
   */
  onCollect?: () => void
  disabled: boolean
  /**
   * Holds the menu open, for the style guide.
   */
  open?: boolean
}

const COLLECT = { id: 'collect', label: 'Collect garbage of all images...' }
const ITEMS = [
  { id: 'file', label: 'Add image from file...' },
  { id: 'generate', label: 'Generate image...' },
  { id: 'new', label: 'New image asset...' },
]

/**
 * The menu button `Add image`.
 */
export const AddImageMenu = ({ onFile, onNew, onGenerate, onCollect, disabled, open }: AddImageMenuProps) => (
  <MenuButton
    label='Add image'
    variant='maker'
    items={onCollect === undefined ? ITEMS : [...ITEMS, COLLECT]}
    disabled={disabled}
    open={open}
    onSelect={(id) => {
      if (id === 'file') {
        onFile()
      } else if (id === 'generate') {
        onGenerate()
      } else if (id === 'collect') {
        onCollect?.()
      } else {
        onNew()
      }
    }}
  />
)
