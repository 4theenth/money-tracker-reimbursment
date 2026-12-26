export interface GitHubReleaseAsset {
  name?: string
  browser_download_url?: string
}

export interface GitHubReleasePayload {
  tag_name?: string
  name?: string
  body?: string
  html_url?: string
  assets?: GitHubReleaseAsset[]
}

export interface ParsedReleaseInfo {
  version: string
  tagName: string
  title: string
  notes: string
  releasePageUrl: string
  downloadUrl: string
}

/**
 * Strips a leading "v" and any build metadata from a semver string.
 */
export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '').split('+')[0]
}

interface ParsedSemver {
  major: number
  minor: number
  patch: number
  prerelease: string[]
}

function parseSemver(raw: string): ParsedSemver | null {
  const normalized = normalizeVersion(raw)
  const [corePart, prePart] = normalized.split('-', 2)
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(corePart)
  if (!match) return null

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: prePart ? prePart.split('.') : [],
  }
}

/**
 * Compares two semver strings: returns 1 if a > b, -1 if a < b, 0 if equal or unparseable.
 */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) return 0

  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1

  // Stable release > prerelease of same core version
  if (pa.prerelease.length === 0 && pb.prerelease.length > 0) return 1
  if (pa.prerelease.length > 0 && pb.prerelease.length === 0) return -1

  const len = Math.max(pa.prerelease.length, pb.prerelease.length)
  for (let i = 0; i < len; i++) {
    const idA = pa.prerelease[i]
    const idB = pb.prerelease[i]
    if (idA === undefined) return -1
    if (idB === undefined) return 1
    if (idA === idB) continue

    const numA = /^\d+$/.test(idA) ? Number(idA) : null
    const numB = /^\d+$/.test(idB) ? Number(idB) : null
    if (numA !== null && numB !== null) {
      return numA > numB ? 1 : -1
    }
    return idA > idB ? 1 : -1
  }

  return 0
}

/**
 * Selects the Windows NSIS installer asset URL from a GitHub release if present.
 */
export function selectInstallerAsset(assets: GitHubReleaseAsset[] | undefined): string | null {
  if (!Array.isArray(assets)) return null
  const preferred = assets.find(
    (asset) =>
      typeof asset.name === 'string' &&
      asset.name.toLowerCase().endsWith('.exe') &&
      typeof asset.browser_download_url === 'string' &&
      asset.browser_download_url.startsWith('https://')
  )
  return preferred?.browser_download_url ?? null
}

/**
 * Extracts normalized update metadata from the GitHub Releases API payload.
 */
export function parseLatestReleasePayload(
  payload: GitHubReleasePayload,
  fallbackReleaseUrl: string
): ParsedReleaseInfo | null {
  if (!payload || typeof payload.tag_name !== 'string' || !payload.tag_name.trim()) {
    return null
  }

  const version = normalizeVersion(payload.tag_name)
  if (!parseSemver(version)) {
    return null
  }

  const releasePageUrl =
    typeof payload.html_url === 'string' && payload.html_url.startsWith('https://')
      ? payload.html_url
      : fallbackReleaseUrl

  const installerUrl = selectInstallerAsset(payload.assets)
  const rawNotes = typeof payload.body === 'string' ? payload.body.trim() : ''
  const notes =
    rawNotes.length > 500 ? `${rawNotes.slice(0, 497).trimEnd()}...` : rawNotes

  return {
    version,
    tagName: payload.tag_name.trim(),
    title: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : payload.tag_name.trim(),
    notes,
    releasePageUrl,
    downloadUrl: installerUrl ?? releasePageUrl,
  }
}
