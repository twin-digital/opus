import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { FLOOR } from './floor-layout.tsx'
import { Picture } from './picture.tsx'

interface Props {
  base: string | undefined
  base2: string | undefined
  patch: string | undefined
  patch2: string | undefined
  edgeN: string | undefined
  edgeE: string | undefined
  edgeS: string | undefined
  edgeW: string | undefined
  cornerNw: string | undefined
  cornerNe: string | undefined
  cornerSe: string | undefined
  cornerSw: string | undefined
  wishem: ViewTools
}

/**
 * The floor: one picture for each cell of the layout, in the order of the rows. Each tile is the art slot of its
 * character (32 by 32 pixels).
 */
const Floor = ({ wishem, ...images }: Props) => (
  <>
    {FLOOR.layout.flatMap((row, line) =>
      Array.from(row, (char, column) => (
        <Picture
          key={`${String(column)}-${String(line)}`}
          image={(images as Partial<Record<string, string>>)[FLOOR.tiles[char].prop]}
          x={FLOOR.tile * column}
          y={FLOOR.tile * line}
          width={FLOOR.tile}
          height={FLOOR.tile}
          wishem={wishem}
        />
      )),
    )}
  </>
)

export default Floor
