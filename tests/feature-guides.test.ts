import { describe, expect, it } from 'vitest'
import { FEATURE_GUIDES, getGuideStorageKey, type FeatureGuideId } from '@/lib/feature-guides'

describe('lib/feature-guides', () => {
  it('defines non-empty anchored steps for every feature guide', () => {
    const ids = Object.keys(FEATURE_GUIDES) as FeatureGuideId[]
    expect(ids.length).toBeGreaterThanOrEqual(10)

    for (const id of ids) {
      const steps = FEATURE_GUIDES[id]
      expect(steps.length).toBeGreaterThan(0)
      for (const step of steps) {
        expect(step.target.trim().length).toBeGreaterThan(0)
        expect(step.title.trim().length).toBeGreaterThan(0)
        expect(step.description.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('produces unique per-feature storage keys', () => {
    const ids = Object.keys(FEATURE_GUIDES) as FeatureGuideId[]
    const keys = new Set(ids.map((id) => getGuideStorageKey(id)))
    expect(keys.size).toBe(ids.length)
  })
})
