import { NextRequest, NextResponse } from "next/server"
import { requireActiveUser, handleAuthError } from "@nba/lib/auth-utils"
import { rateLimitMiddleware } from "@nba/lib/rate-limit"
import { getLinkPreview, UnsafeUrlError } from "@nba/lib/services/link-preview"

const unfurlRateLimit = rateLimitMiddleware({ window: 60, max: 20 })

export async function GET(req: NextRequest) {
  try {
    const session = await requireActiveUser()
    const limited = await unfurlRateLimit(req, session.user.id)
    if (limited) return limited

    const url = req.nextUrl.searchParams.get("url")
    if (!url) {
      return NextResponse.json({ error: "Paramètre url manquant." }, { status: 400 })
    }

    const preview = await getLinkPreview(url)
    return NextResponse.json({ preview })
  } catch (error) {
    if (error instanceof UnsafeUrlError) {
      return NextResponse.json({ error: "URL non autorisée." }, { status: 400 })
    }
    return handleAuthError(error)
  }
}
