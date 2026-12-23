/** `major.minor.patch` of a version string; a leading `v` and any suffix (`-rc1`, `+build`) are ignored. */
function parse(version: string): [number, number, number] | null {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(version.trim())
  if (!m) return null
  return [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)]
}

/** True when `version` is at least `min`. Unknown or unparsable versions are never enough. */
export function versionAtLeast(version: string | null | undefined, min: string): boolean {
  if (!version) return false
  const v = parse(version)
  const m = parse(min)
  if (!v || !m) return false
  for (let i = 0; i < 3; i++) {
    if (v[i] !== m[i]) return v[i] > m[i]
  }
  return true
}
