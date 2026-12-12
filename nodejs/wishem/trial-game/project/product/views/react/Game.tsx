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
  fontSize: 16,
  lineHeight: '32px',
  userSelect: 'none',
}

const line: CSSProperties = { position: 'absolute', left: 0, right: 0, top: 0, textAlign: 'center' }

/**
 * The stage: the art slot background (448 by 512 pixels), each piece of the game in the order of `sprites`, the score,
 * the wave, and one image of the art slot lives-icon (24 by 24 pixels) for each life.
 */
const Game = ({ score = 0, lives = 0, wave = 1, state, background, livesIcon, sprites = [], wishem }: Props) => (
  <div style={stage}>
    <Picture image={background} x={0} y={0} width={STAGE.width} height={STAGE.height} wishem={wishem} />
    {sprites}
    <div style={{ ...line, left: 16, textAlign: 'left' }}>{`SCORE ${String(score).padStart(5, '0')}`}</div>
    <div style={line}>{`WAVE ${String(wave)}`}</div>
    {Array.from({ length: Math.max(0, lives) }, (_, index) => (
      <Picture key={index} image={livesIcon} x={408 - 32 * index} y={4} width={24} height={24} wishem={wishem} />
    ))}
    {state === 'over' ?
      <div style={{ ...line, top: 224, fontSize: 32 }}>GAME OVER</div>
    : null}
  </div>
)

export default Game
