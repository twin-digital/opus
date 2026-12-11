import type { CSSProperties, ReactNode } from 'react'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Picture, SCALE, STAGE } from './picture.tsx'

interface Props {
  score: number | undefined
  lives: number | undefined
  wave: number | undefined
  state: string | undefined
  background: string | undefined
  livesIcon: string | undefined
  sprites: readonly ReactNode[] | undefined
  wishem: ViewTools
}

const stage: CSSProperties = {
  position: 'relative',
  width: STAGE.width * SCALE,
  height: STAGE.height * SCALE,
  overflow: 'hidden',
  background: '#000000',
  color: '#ffffff',
  fontFamily: 'monospace',
  fontSize: 8 * SCALE,
  lineHeight: `${String(16 * SCALE)}px`,
  userSelect: 'none',
}

const line: CSSProperties = { position: 'absolute', left: 0, right: 0, top: 0, textAlign: 'center' }

/**
 * The stage: the art slot background (224 by 256 pixels), each piece of the game in the order of `sprites`, the score,
 * the wave, and one image of the art slot lives-icon (8 by 8 pixels) for each life.
 */
const Game = ({ score = 0, lives = 0, wave = 1, state, background, livesIcon, sprites = [], wishem }: Props) => (
  <div style={stage}>
    <Picture image={background} x={0} y={0} width={STAGE.width} height={STAGE.height} wishem={wishem} />
    {sprites}
    <div style={{ ...line, left: 8 * SCALE, textAlign: 'left' }}>{`SCORE ${String(score).padStart(5, '0')}`}</div>
    <div style={line}>{`WAVE ${String(wave)}`}</div>
    {Array.from({ length: Math.max(0, lives) }, (_, index) => (
      <Picture
        key={index}
        image={livesIcon}
        x={STAGE.width - 16 - index * 12}
        y={4}
        width={8}
        height={8}
        wishem={wishem}
      />
    ))}
    {state === 'over' ?
      <div style={{ ...line, top: 112 * SCALE, fontSize: 16 * SCALE }}>GAME OVER</div>
    : null}
  </div>
)

export default Game
