const NO_ADDRESS = 'This link has no address, so it gives no URL of bytes.'

/**
 * The URL of the bytes of a hash, from the WebSocket address of a link. Throws when `url` is no WebSocket address.
 */
export const bytesUrl = (url: string | undefined, hash: string): string => {
  const match = url === undefined ? null : /^ws(s?):\/\/([^/?#]+)([^?#]*)/i.exec(url)
  if (match === null) {
    throw new Error(NO_ADDRESS)
  }
  const secure = match[1].toLowerCase()
  const path = match[3]
  const base = path.slice(0, path.lastIndexOf('/') + 1) || '/'
  return `http${secure}://${match[2]}${base}bytes/${encodeURIComponent(hash)}`
}
