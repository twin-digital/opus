import { Badge } from '@thrashplay/wishem-ui'

export interface ProblemCountsProps {
  errors: number
  warnings: number
}

const count = (n: number, one: string): string => `${String(n)} ${n === 1 ? one : `${one}s`}`

/**
 * The count of the errors and the count of the warnings as two badges. A count of 0 has the neutral role.
 */
export const ProblemCounts = ({ errors, warnings }: ProblemCountsProps) => (
  <>
    <Badge variant={errors > 0 ? 'danger' : 'neutral'}>{count(errors, 'error')}</Badge>
    <Badge variant={warnings > 0 ? 'warning' : 'neutral'}>{count(warnings, 'warning')}</Badge>
  </>
)
