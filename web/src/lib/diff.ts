/**
 * Canonical JSON string for value comparison: object keys sorted, null fields
 * dropped. Arrays keep their order (arrays are ordered by contract). Use it
 * whenever two values must be compared structurally, independent of key order.
 */
export function canon(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const entries = Object.entries(v as Record<string, unknown>)
        .filter(([, x]) => x != null)
        .sort(([a], [b]) => a.localeCompare(b))
      return Object.fromEntries(entries)
    }
    return v
  })
}
