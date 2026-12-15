import { MenuButton } from '@thrashplay/wishem-ui'

export interface AddImageMenuProps {
  onFile: () => void
  onNew: () => void
  onGenerate: () => void
  disabled: boolean
  /**
   * Holds the menu open, for the style guide.
   */
  open?: boolean
}

const ITEMS = [
  { id: 'file', label: 'Add image from file...' },
  { id: 'generate', label: 'Generate image...' },
  { id: 'new', label: 'New image asset...' },
]

/**
 * The menu button `Add image`.
 */
export const AddImageMenu = ({ onFile, onNew, onGenerate, disabled, open }: AddImageMenuProps) => (
  <MenuButton
    label='Add image'
    variant='maker'
    items={ITEMS}
    disabled={disabled}
    open={open}
    onSelect={(id) => {
      if (id === 'file') {
        onFile()
      } else if (id === 'generate') {
        onGenerate()
      } else {
        onNew()
      }
    }}
  />
)
