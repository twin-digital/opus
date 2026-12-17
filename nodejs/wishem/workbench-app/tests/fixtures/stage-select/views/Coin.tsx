interface Props {
  value: number | undefined
}

const Coin = ({ value }: Props) => (
  <div data-coin={value} style={{ width: 40, height: 40, background: 'currentColor', boxSizing: 'border-box' }} />
)

export default Coin
