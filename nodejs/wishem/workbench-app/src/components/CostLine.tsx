export interface CostLineProps {
  label: string
  /**
   * In US dollars. With no value, nothing shows.
   */
  cost: number | undefined
}

export const dollars = (usd: number): string => `$${usd.toFixed(2)}`

/**
 * A label and an amount of money.
 */
export const CostLine = ({ label, cost }: CostLineProps) =>
  cost === undefined ? null : (
    <p className='text-ui text-fg'>
      <span className='font-mono text-label font-medium text-fg-muted uppercase'>{label}</span> {dollars(cost)}
    </p>
  )
