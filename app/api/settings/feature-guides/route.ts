import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { FEATURE_GUIDES, type FeatureGuideId } from '@/lib/feature-guides'

const SEEN_GUIDES_SETTING_KEY = 'seen_feature_guides'

const VALID_GUIDE_IDS = new Set<string>(Object.keys(FEATURE_GUIDES))

function parseSeenList(raw: string | null | undefined): FeatureGuideId[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const unique = new Set<FeatureGuideId>()
    for (const item of parsed) {
      if (typeof item === 'string' && VALID_GUIDE_IDS.has(item)) {
        unique.add(item as FeatureGuideId)
      }
    }
    return Array.from(unique)
  } catch {
    return []
  }
}

async function readSeenGuides(): Promise<FeatureGuideId[]> {
  const setting = await prisma.appSettings.findUnique({
    where: { key: SEEN_GUIDES_SETTING_KEY },
  })
  return parseSeenList(setting?.value)
}

async function writeSeenGuides(list: FeatureGuideId[]): Promise<FeatureGuideId[]> {
  const normalized = Array.from(new Set(list.filter((id) => VALID_GUIDE_IDS.has(id))))
  await prisma.appSettings.upsert({
    where: { key: SEEN_GUIDES_SETTING_KEY },
    update: { value: JSON.stringify(normalized) },
    create: {
      key: SEEN_GUIDES_SETTING_KEY,
      value: JSON.stringify(normalized),
    },
  })
  return normalized
}

// GET /api/settings/feature-guides - Returns list of feature guide IDs already dismissed/completed
export async function GET() {
  try {
    const seen = await readSeenGuides()
    return NextResponse.json({ seen })
  } catch (error) {
    console.error('Error loading seen feature guides:', error)
    return NextResponse.json({ error: 'Gagal memuat status panduan' }, { status: 500 })
  }
}

// POST /api/settings/feature-guides - Marks one or more feature guides as seen permanently in SQLite
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { featureId?: unknown; seen?: unknown }
    const existing = await readSeenGuides()
    const merged = new Set<FeatureGuideId>(existing)

    if (typeof body.featureId === 'string' && VALID_GUIDE_IDS.has(body.featureId)) {
      merged.add(body.featureId as FeatureGuideId)
    }

    if (Array.isArray(body.seen)) {
      for (const item of body.seen) {
        if (typeof item === 'string' && VALID_GUIDE_IDS.has(item)) {
          merged.add(item as FeatureGuideId)
        }
      }
    }

    const updated = await writeSeenGuides(Array.from(merged))
    return NextResponse.json({ success: true, seen: updated })
  } catch (error) {
    console.error('Error saving seen feature guide:', error)
    return NextResponse.json({ error: 'Gagal menyimpan status panduan' }, { status: 500 })
  }
}

// DELETE /api/settings/feature-guides - Resets all feature guides so they auto-show again on next visit
export async function DELETE() {
  try {
    const updated = await writeSeenGuides([])
    return NextResponse.json({ success: true, seen: updated })
  } catch (error) {
    console.error('Error resetting seen feature guides:', error)
    return NextResponse.json({ error: 'Gagal mereset status panduan' }, { status: 500 })
  }
}
