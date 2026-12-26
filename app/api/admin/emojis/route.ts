import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emojiOptions } from '@/lib/config/emojis'

const EMOJI_SETTINGS_KEY = 'emoji_options'

export async function GET() {
  try {
    const setting = await prisma.appSettings.findUnique({
      where: { key: EMOJI_SETTINGS_KEY },
    })

    if (setting?.value) {
      try {
        const parsed = JSON.parse(setting.value)
        if (Array.isArray(parsed) && parsed.length > 0) {
          return NextResponse.json({ emojis: parsed })
        }
      } catch {
        // Fallback to default emojiOptions if stored JSON is malformed
      }
    }

    return NextResponse.json({ emojis: emojiOptions })
  } catch (error) {
    console.error('Error reading emoji config:', error)
    return NextResponse.json(
      { error: 'Failed to read emoji config' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const { emojis } = await request.json()

    if (!Array.isArray(emojis)) {
      return NextResponse.json(
        { error: 'Invalid emoji array' },
        { status: 400 }
      )
    }

    const emojiRegex = /\p{Emoji}/u
    const validEmojis = emojis.filter((e) => {
      return (
        e &&
        typeof e === 'string' &&
        e.trim().length > 0 &&
        emojiRegex.test(e)
      )
    })

    if (validEmojis.length === 0) {
      return NextResponse.json(
        {
          error: 'No valid emoji found',
          message: 'Please provide at least one emoji',
        },
        { status: 400 }
      )
    }

    const uniqueEmojis = [...new Set(validEmojis.map((e) => e.trim()))]

    await prisma.appSettings.upsert({
      where: { key: EMOJI_SETTINGS_KEY },
      update: { value: JSON.stringify(uniqueEmojis) },
      create: {
        key: EMOJI_SETTINGS_KEY,
        value: JSON.stringify(uniqueEmojis),
      },
    })

    return NextResponse.json({
      success: true,
      count: uniqueEmojis.length,
      emojis: uniqueEmojis,
      message: 'Emoji config updated successfully',
    })
  } catch (error) {
    console.error('Error updating emoji config:', error)
    return NextResponse.json(
      { error: 'Failed to update emoji config' },
      { status: 500 }
    )
  }
}
