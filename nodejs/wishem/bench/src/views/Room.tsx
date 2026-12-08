import type { ViewTools } from '@thrashplay/wishem-renderer-react'

const COLUMNS = 40
const CELL = 16

const TILE_CLASSES: Readonly<Record<string, string>> = { '#': 'tile-wall', '.': 'tile-floor' }

interface Props {
  tiles: string | undefined
  shown: boolean | undefined
  wishem: ViewTools
}

/**
 * Draws one element for each tile of the shown room.
 */
const Room = ({ tiles, shown }: Props) =>
  shown !== true || tiles === undefined ?
    null
  : <div
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${String(COLUMNS)}, ${String(CELL)}px)`,
        gridAutoRows: `${String(CELL)}px`,
      }}
    >
      {Array.from(tiles.replaceAll('\n', ''), (tile, index) => (
        <div key={index} data-tile className={TILE_CLASSES[tile]} />
      ))}
    </div>

export default Room
