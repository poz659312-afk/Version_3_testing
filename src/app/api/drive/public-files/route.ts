import { NextRequest, NextResponse } from 'next/server'
import { google } from 'googleapis'
import { checkRateLimit, getRequestIdentifier, RateLimitTier } from '@/lib/rate-limit'
import { getServerStudentSession } from '@/lib/auth-server'

const ID_PATTERN = /^[a-zA-Z0-9_-]{5,100}$/

export async function GET(request: NextRequest) {
  try {
    const identifier = getRequestIdentifier(request)
    const rateLimit = checkRateLimit(`drive_public:${identifier}`, RateLimitTier.READ)
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please slow down.' },
        { status: 429 }
      )
    }

    const { searchParams } = new URL(request.url)
    const rawPageSize = parseInt(searchParams.get('pageSize') || '20', 10)
    const pageSize = Math.min(Math.max(1, isNaN(rawPageSize) ? 20 : rawPageSize), 100)
    const pageToken = searchParams.get('pageToken')
    const folderId = searchParams.get('folderId')
    const fileId = searchParams.get('fileId')
    const type = searchParams.get('type') // 'info' for single file info

    // Admin manual-refresh / after-upload path only: `fresh=1` bypasses the
    // CDN cache, but is honored ONLY for a signed-in admin, so normal
    // student traffic keeps the exact same 5-minute CDN caching and costs
    // zero extra Drive/API resources. The session check runs only when
    // fresh=1 is present.
    let cacheControl = 'public, s-maxage=300, stale-while-revalidate=600'
    if (searchParams.get('fresh') === '1') {
      const session = await getServerStudentSession()
      if (session?.is_admin || session?.is_super_admin) {
        cacheControl = 'no-store'
      }
    }

    if (folderId && !ID_PATTERN.test(folderId)) {
      return NextResponse.json({ error: 'Invalid folder identifier format' }, { status: 400 })
    }
    if (fileId && !ID_PATTERN.test(fileId)) {
      return NextResponse.json({ error: 'Invalid file identifier format' }, { status: 400 })
    }
    
    // Use API key for public access (no authentication required)
    const drive = google.drive({ 
      version: 'v3', 
      auth: process.env.GOOGLE_DRIVE_API_KEY 
    })

    // Handle single file info request
    if (type === 'info' && fileId) {
      const response = await drive.files.get({
        fileId: fileId,
        fields: 'id, name, parents, mimeType, size, createdTime, modifiedTime, owners, webViewLink, webContentLink, thumbnailLink',
        supportsAllDrives: true
      })
      
      return NextResponse.json(response.data, {
        headers: { 'Cache-Control': cacheControl },
      })
    }

    // Handle folder contents listing
    let query = 'trashed=false'
    if (folderId) {
      query += ` and '${folderId}' in parents`
    }

    const response = await drive.files.list({
      q: query,
      pageSize: pageSize,
      pageToken: pageToken || undefined,
      fields: 'nextPageToken, files(id, name, mimeType, size, createdTime, modifiedTime, owners, webViewLink, webContentLink, thumbnailLink, parents)',
      orderBy: 'folder,name',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true
    })
    
    // Natural sort (1, 2, 10 — not 1, 10, 2), folders first. Drive's
    // orderBy 'folder,name' is lexicographic, so re-sort the returned page
    // in memory: no extra Drive API calls.
    const files = [...(response.data.files || [])].sort((a, b) => {
      const aFolder = a.mimeType?.includes('folder') ? 0 : 1
      const bFolder = b.mimeType?.includes('folder') ? 0 : 1
      if (aFolder !== bFolder) return aFolder - bFolder
      return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' })
    })

    return NextResponse.json({
      files,
      nextPageToken: response.data.nextPageToken
    }, {
      headers: { 'Cache-Control': cacheControl },
    })
    
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    const upstreamStatus =
      (error as { code?: number; response?: { status?: number } })?.code ??
      (error as { response?: { status?: number } })?.response?.status

    // The API key can only read files shared with "anyone with the link".
    // A 403/404 here is expected for private course folders: the client
    // falls back to the authenticated Drive API, so don't log it as an
    // error. Include the id so a folder that should be public can be found.
    if (
      upstreamStatus === 403 ||
      upstreamStatus === 404 ||
      errorMessage.includes('permission') ||
      errorMessage.includes('access')
    ) {
      const { searchParams } = new URL(request.url)
      console.warn(
        'Public Drive access denied, client will use authenticated fallback:',
        searchParams.get('fileId') || searchParams.get('folderId') || 'unknown id'
      )
      return NextResponse.json(
        {
          error: 'This content requires authentication. Please contact an administrator.',
          code: 'requires_auth',
        },
        { status: 403 }
      )
    }

    console.error('Error listing public drive files:', error)
    
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    )
  }
}
export const dynamic = 'force-dynamic';
