import { createHash } from 'node:crypto'

/**
 * The content hash of bytes: `sha256-` and 64 lowercase hexadecimal digits.
 */
export const contentHash = (data: Uint8Array): string => `sha256-${createHash('sha256').update(data).digest('hex')}`
