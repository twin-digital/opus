import { Badge, type BadgeVariant } from '@thrashplay/wishem-ui'
import type { ScriptStatus } from './script-status.js'

export interface ScriptStatusBadgeProps {
  status: ScriptStatus
}

const badges: Record<ScriptStatus, { variant: BadgeVariant; text: string }> = {
  none: { variant: 'neutral', text: 'No script' },
  'from-wish': { variant: 'spirit', text: 'From wish' },
  'hand-written': { variant: 'maker', text: 'Hand-written' },
  error: { variant: 'danger', text: 'Error' },
}

/**
 * The status of a script as a badge: neutral, spirit, maker, or danger.
 */
export const ScriptStatusBadge = ({ status }: ScriptStatusBadgeProps) => (
  <Badge variant={badges[status].variant}>{badges[status].text}</Badge>
)
