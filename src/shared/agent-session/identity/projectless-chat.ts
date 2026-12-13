/** Scope sidebar chat requests and their session IDs without accepting a path from the client. */
export const PROJECTLESS_CHAT_PREFIX = 'projectless-'

export function isProjectlessChatId(id: string): boolean {
  return (
    id.startsWith(PROJECTLESS_CHAT_PREFIX) &&
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id.slice(PROJECTLESS_CHAT_PREFIX.length))
  )
}
