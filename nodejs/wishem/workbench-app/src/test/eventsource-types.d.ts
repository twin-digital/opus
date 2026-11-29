// The types of `eventsource` that `@modelcontextprotocol/client` uses.
// The real package has a `source` condition that points to TypeScript files, which the type check of this package
// would check with the browser libraries. `paths` in `tsconfig.options.json` maps the package to this file.
export interface ErrorEvent extends Event {
  readonly code?: number
  readonly message?: string
}

export interface EventSourceInit {
  readonly withCredentials?: boolean
  readonly fetch?: typeof fetch
}
