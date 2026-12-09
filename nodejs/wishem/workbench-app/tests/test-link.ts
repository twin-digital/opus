import { randomBytes } from 'node:crypto'
import { openLink, type Channel, type IoSubsystem, type RemoteLink } from '@thrashplay/wishem-hub'

/**
 * Opens a link of a browser test. Each subsystem ID gets a suffix that is unique to the link, because the hub holds the
 * IDs of a closed link until it sees the close. The keys of `ports` are the IDs that the caller gives.
 *
 * @example
 * const link = await openTestLink(channel, [{ id: 'guide', kind: 'input' }])
 * link.ports.guide.subsystem.id // 'guide-<16 hex>'
 */
export const openTestLink = async (channel: Channel, subsystems: readonly IoSubsystem[]): Promise<RemoteLink> => {
  const suffix = randomBytes(8).toString('hex')
  const unique = (id: string) => `${id}-${suffix}`
  const link = await openLink(
    channel,
    subsystems.map(({ id, kind }) => ({ id: unique(id), kind })),
  )
  return { ...link, ports: Object.fromEntries(subsystems.map(({ id }) => [id, link.ports[unique(id)]])) }
}
