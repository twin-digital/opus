/**
 * A fault in an input file. The message is `<file>: <fault>`.
 */
export class InputError extends Error {}

/**
 * The Claude command is not installed.
 */
export class ClaudeMissingError extends Error {}
