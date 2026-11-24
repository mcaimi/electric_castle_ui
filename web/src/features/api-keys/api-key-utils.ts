import type { ApiKeyView, Scope } from '@/api/types'

const ORDER: Scope[] = ['read', 'write', 'admin']

/** Highest scope granted (scopes are hierarchical: admin ⊃ write ⊃ read). */
export function topScope(scopes: readonly string[]): Scope | null {
  let top = -1
  for (const s of scopes) top = Math.max(top, ORDER.indexOf(s as Scope))
  return top >= 0 ? ORDER[top] : null
}

export function isOwnKey(key: Pick<ApiKeyView, 'prefix'>, consolePrefix: string | null): boolean {
  return !!consolePrefix && key.prefix === consolePrefix
}

/** Active keys first (newest first), then revoked ones. */
export function sortKeys(keys: readonly ApiKeyView[]): ApiKeyView[] {
  return [...keys].sort((a, b) => {
    if (!!a.revoked_at !== !!b.revoked_at) return a.revoked_at ? 1 : -1
    return b.created_at.localeCompare(a.created_at)
  })
}

export const SCOPE_HELP: Record<Scope, string> = {
  read: 'View instances, GPUs, metrics, logs and events.',
  write: 'Everything in read, plus create, change, start, stop and delete instances.',
  admin: 'Everything in write, plus manage API keys.',
}
