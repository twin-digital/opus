import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  readonly value: number | undefined
  readonly wishem: ViewTools
}

const Coin = ({ value }: Props) => (
  <div
    role='img'
    aria-label='Coin'
    data-coin={value}
    style={{ width: 40, height: 40, background: 'currentColor', boxSizing: 'border-box' }}
  />
)

export default Coin
