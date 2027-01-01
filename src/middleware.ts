import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

// ⚠️ Toggle this to enable/disable maintenance mode
const MAINTENANCE_MODE = false

// Block scrapers/crawlers but allow legit search engines
const BLOCKED_BOT_PATTERNS = /scraper|crawler|spider|curl|wget|python-requests|Go-http-client|httpclient|java\/|libwww|lwp-trivial|sitesucker|grab|fetch|node-fetch/i
const ALLOWED_BOTS = /googlebot|bingbot|yandexbot|duckduckbot|slurp|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegram/i

export async function middleware(request: NextRequest) {
  const host = request.headers.get('host') || ''
  if (host.includes('chameleon-nu.tech')) {
    const targetUrl = new URL(request.nextUrl.pathname + request.nextUrl.search, 'https://chameleon-nu.vercel.app')
    return NextResponse.redirect(targetUrl, 308)
  }

  const { pathname } = request.nextUrl
  const userAgent = request.headers.get('user-agent') || ''

  // Block malicious bots (but allow search engines)
  if (BLOCKED_BOT_PATTERNS.test(userAgent) && !ALLOWED_BOTS.test(userAgent)) {
    return new NextResponse('Forbidden', { status: 403 })
  }

  // If maintenance mode is enabled
  if (MAINTENANCE_MODE) {
    // Allow access to maintenance page itself and essential assets
    const allowedPaths = [
      '/maintenance',
      '/api',
      '/_next',
      '/favicon.ico',
    ]

    // Check if the path is allowed
    const isAllowed = allowedPaths.some(path => pathname.startsWith(path))

    // If not allowed, redirect to maintenance page
    if (!isAllowed) {
      const maintenanceUrl = new URL('/maintenance', request.url)
      return NextResponse.redirect(maintenanceUrl)
    }
  }

  // Refresh user session only on protected route document requests that have auth cookies
  let response = NextResponse.next({
    request,
  })

  const acceptHeader = request.headers.get('accept') || ''
  const isHtmlPage = acceptHeader.includes('text/html')
  const hasAuthCookie = request.cookies.getAll().some(cookie => cookie.name.includes('auth-token'))

  // Fast redirect for signed-out visitors before the IDE page starts streaming.
  // The page itself and the run API still verify the real session server-side.
  if (pathname === '/ide' || pathname.startsWith('/ide/')) {
    if (!hasAuthCookie) {
      const signInUrl = new URL('/auth/signin?next=%2Fide', request.url)
      return NextResponse.redirect(signInUrl)
    }
  }

  const PROTECTED_PREFIXES = ['/profile', '/admin', '/study-spaces', '/drive', '/store', '/quiz', '/settings', '/dashboard', '/ide', '/recap']
  const isProtectedRoute = PROTECTED_PREFIXES.some(prefix => pathname.startsWith(prefix))

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (isProtectedRoute && isHtmlPage && hasAuthCookie && supabaseUrl && supabaseAnonKey) {
    try {
      const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
          getAll() {
            return request.cookies.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) => {
              request.cookies.set(name, value)
            })
            response = NextResponse.next({
              request,
            })
            cookiesToSet.forEach(({ name, value, options }) => {
              response.cookies.set(name, value, options)
            })
          },
        },
      })
      const { error } = await supabase.auth.getUser()

      // A refresh token Supabase no longer knows (stale/revoked cookie) can
      // never recover, so clear the dead auth cookies instead of retrying
      // (and logging) the same failure on every protected page. The visitor
      // then gets a clean signed-out state and can sign in again.
      if (error?.code === 'refresh_token_not_found') {
        request.cookies.getAll()
          .filter(cookie => cookie.name.includes('auth-token'))
          .forEach(cookie => response.cookies.delete({ name: cookie.name, path: '/' }))
      }
    } catch (e) {
      console.error('Middleware Supabase session update error:', e)
    }
  }

  return response
}

// Only run middleware on page routes – skip static assets, API routes, and public files
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|json|mp3|mp4|css|js|woff|woff2|ttf|eot)$).*)',
  ],
}


