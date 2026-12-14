import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

export const config = {
  matcher: ['/admin', '/admin/:path*', '/api/submissions/:path*'],
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

export function proxy(req: NextRequest) {
  const expectedUser = process.env.ADMIN_USERNAME
  const expectedPass = process.env.ADMIN_PASSWORD
  if (!expectedUser || !expectedPass) {
    return new NextResponse('Admin credentials not configured', { status: 500 })
  }

  const authHeader = req.headers.get('authorization')

  if (authHeader?.startsWith('Basic ')) {
    const base64 = authHeader.slice('Basic '.length)
    // Proxy runs on Node.js runtime — use Buffer instead of atob()
    const decoded = Buffer.from(base64, 'base64').toString('utf8')
    const colonIdx = decoded.indexOf(':')
    if (colonIdx !== -1) {
      const username = decoded.slice(0, colonIdx)
      const password = decoded.slice(colonIdx + 1)

      if (safeEqual(username, expectedUser) && safeEqual(password, expectedPass)) {
        return NextResponse.next()
      }
    }
  }

  return new NextResponse('Unauthorized', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="CultureRoute Admin"',
    },
  })
}
