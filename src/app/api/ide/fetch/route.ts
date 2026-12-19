import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerStudentSessionUncached } from "@/lib/auth-server";
import { checkRateLimit, RateLimitTier } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const ALLOWED_HOSTS = new Set([
  "api.github.com",
  "github.com",
  "raw.githubusercontent.com",
  "gist.githubusercontent.com",
  "objects.githubusercontent.com",
  "codeload.github.com",
]);
const ALLOWED_HOST_SUFFIXES = [".githubusercontent.com"];
const MAX_REDIRECTS = 5;
const MAX_BYTES = 64 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 180000;
const RESOURCE_CACHE_TTL_MS = 10 * 60 * 1000;
const RESOURCE_CACHE_MAX_BYTES = 96 * 1024 * 1024;
const SESSION_CACHE_TTL_MS = 30 * 1000;
const SESSION_CACHE_MAX_ENTRIES = 2000;
const MAX_PREFETCH_FILES = 24;
const PREFETCH_CONCURRENCY = 4;
const HEIF_EXTENSIONS = /\.(?:heic|heif)$/i;
const HEIF_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "hevm",
  "hevs",
  "mif1",
  "msf1",
]);

function isHeifBuffer(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer, 0, Math.min(12, buffer.byteLength));
  if (bytes.length < 12) return false;
  if (
    bytes[4] !== 0x66 ||
    bytes[5] !== 0x74 ||
    bytes[6] !== 0x79 ||
    bytes[7] !== 0x70
  ) {
    return false;
  }
  const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  return HEIF_BRANDS.has(brand.toLowerCase());
}

async function convertHeifToPng(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const convert = (await import("heic-convert")).default;
  const converted = await convert({
    buffer: Buffer.from(buffer),
    format: "PNG",
    quality: 1,
  });
  const bytes =
    converted instanceof Uint8Array
      ? Uint8Array.from(converted)
      : new Uint8Array(converted);
  return bytes.buffer as ArrayBuffer;
}

function errorJson(message: string, status: number) {
  const body = JSON.stringify({ error: message });
  return new NextResponse(body, {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": String(Buffer.byteLength(body)),
      "Cache-Control": "no-store",
    },
  });
}

function isAllowedTarget(url: URL): boolean {
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  return (
    ALLOWED_HOSTS.has(host) ||
    ALLOWED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
  );
}

type ServerStudentSession = Awaited<
  ReturnType<typeof getServerStudentSessionUncached>
>;

interface CachedResource {
  body: ArrayBuffer;
  contentType: string;
  size: number;
  expiresAt: number;
}

class ProxyRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type IdeFetchGlobal = typeof globalThis & {
  __chameleonIdeFetchResources?: Map<string, CachedResource>;
  __chameleonIdeFetchInflight?: Map<string, Promise<CachedResource>>;
  __chameleonIdeFetchSessions?: Map<
    string,
    { session: NonNullable<ServerStudentSession>; expiresAt: number }
  >;
  __chameleonIdeFetchPrefetched?: Set<string>;
};

const ideFetchGlobal = globalThis as IdeFetchGlobal;
const resourceCache =
  (ideFetchGlobal.__chameleonIdeFetchResources ??= new Map());
const inflightResources =
  (ideFetchGlobal.__chameleonIdeFetchInflight ??= new Map());
const sessionCache = (ideFetchGlobal.__chameleonIdeFetchSessions ??= new Map());
const prefetchedResources =
  (ideFetchGlobal.__chameleonIdeFetchPrefetched ??= new Set());

function trimResourceCache() {
  const now = Date.now();
  let totalBytes = 0;
  for (const [key, entry] of resourceCache) {
    if (entry.expiresAt <= now) resourceCache.delete(key);
    else totalBytes += entry.size;
  }
  for (const [key, entry] of resourceCache) {
    if (totalBytes <= RESOURCE_CACHE_MAX_BYTES) break;
    resourceCache.delete(key);
    totalBytes -= entry.size;
  }
}

async function downloadResource(
  target: URL,
  accept: string
): Promise<CachedResource> {
  let current = target;
  let upstream: Response | null = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(current.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent": "Chameleon-IDE",
        Accept: accept,
        "Accept-Encoding": "identity",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        upstream = response;
        break;
      }
      if (hop === MAX_REDIRECTS) {
        throw new ProxyRequestError("Too many redirects.", 502);
      }
      const next = new URL(location, current);
      if (!isAllowedTarget(next)) {
        throw new ProxyRequestError("Redirect target is not allowed.", 403);
      }
      current = next;
      continue;
    }

    upstream = response;
    break;
  }

  if (!upstream) {
    throw new ProxyRequestError("Upstream request failed.", 502);
  }
  if (!upstream.ok) {
    const status =
      upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502;
    throw new ProxyRequestError(
      `Upstream request failed (${upstream.status}).`,
      status
    );
  }

  const declaredLength = Number(upstream.headers.get("content-length") || "0");
  if (declaredLength > MAX_BYTES) {
    throw new ProxyRequestError(
      "The requested file is too large to download in the IDE.",
      413
    );
  }

  const buffer = await upstream.arrayBuffer();
  if (buffer.byteLength > MAX_BYTES) {
    throw new ProxyRequestError(
      "The requested file is too large to download in the IDE.",
      413
    );
  }

  let body: ArrayBuffer = buffer;
  let contentType =
    upstream.headers.get("content-type") || "application/octet-stream";
  if (HEIF_EXTENSIONS.test(current.pathname) || isHeifBuffer(buffer)) {
    try {
      body = await convertHeifToPng(buffer);
      contentType = "image/png";
    } catch (conversionError) {
      console.error("IDE fetch HEIC conversion failed:", conversionError);
      throw new ProxyRequestError("Couldn't decode this HEIC/HEIF image.", 502);
    }
  }

  return {
    body,
    contentType,
    size: body.byteLength,
    expiresAt: Date.now() + RESOURCE_CACHE_TTL_MS,
  };
}

async function fetchResource(target: URL, accept: string): Promise<CachedResource> {
  const cacheKey = target.href;
  const cached = resourceCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    resourceCache.delete(cacheKey);
    resourceCache.set(cacheKey, cached);
    return cached;
  }
  if (cached) resourceCache.delete(cacheKey);

  const pending = inflightResources.get(cacheKey);
  if (pending) return pending;

  const request = downloadResource(target, accept)
    .then((resource) => {
      if (resource.size <= RESOURCE_CACHE_MAX_BYTES) {
        resourceCache.set(cacheKey, resource);
        trimResourceCache();
      }
      return resource;
    })
    .finally(() => {
      if (inflightResources.get(cacheKey) === request) {
        inflightResources.delete(cacheKey);
      }
    });
  inflightResources.set(cacheKey, request);
  return request;
}

function prefetchGitHubListing(target: URL, resource: CachedResource) {
  if (target.hostname.toLowerCase() !== "api.github.com") return;
  if (!/\/contents(?:\/|$)/i.test(target.pathname)) return;
  if (!/json/i.test(resource.contentType)) return;

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(resource.body));
  } catch {
    return;
  }
  if (!Array.isArray(parsed)) return;

  const candidates: URL[] = [];
  let declaredBytes = 0;
  for (const item of parsed) {
    if (candidates.length >= MAX_PREFETCH_FILES) break;
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (record.type !== "file" || typeof record.download_url !== "string") {
      continue;
    }

    let downloadUrl: URL;
    try {
      downloadUrl = new URL(record.download_url);
    } catch {
      continue;
    }
    if (!isAllowedTarget(downloadUrl)) continue;
    const size = typeof record.size === "number" ? record.size : 0;
    if (declaredBytes + size > MAX_BYTES) continue;
    if (prefetchedResources.has(downloadUrl.href)) continue;
    declaredBytes += size;
    candidates.push(downloadUrl);
  }

  if (candidates.length === 0) return;
  if (prefetchedResources.size > 5000) prefetchedResources.clear();

  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < candidates.length) {
      const url = candidates[nextIndex];
      nextIndex += 1;
      if (prefetchedResources.has(url.href)) continue;
      prefetchedResources.add(url.href);
      try {
        await fetchResource(url, "*/*");
      } catch {
        // Prefetch is best effort and should never break the user's request.
      }
    }
  };
  const concurrency = Math.min(PREFETCH_CONCURRENCY, candidates.length);
  for (let index = 0; index < concurrency; index += 1) {
    void worker();
  }
}

function getSessionCacheKey(request: NextRequest): string {
  const cookie = request.headers.get("cookie");
  if (!cookie) return "";
  return createHash("sha256").update(cookie).digest("hex");
}

export async function GET(request: NextRequest) {
  const sessionKey = getSessionCacheKey(request);
  let session: ServerStudentSession = null;
  if (sessionKey) {
    const cachedSession = sessionCache.get(sessionKey);
    if (cachedSession && cachedSession.expiresAt > Date.now()) {
      session = cachedSession.session;
    } else if (cachedSession) {
      sessionCache.delete(sessionKey);
    }
  }
  if (!session) {
    session = await getServerStudentSessionUncached();
    if (session?.auth_id && sessionKey) {
      if (sessionCache.size >= SESSION_CACHE_MAX_ENTRIES) sessionCache.clear();
      sessionCache.set(sessionKey, {
        session: session,
        expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
      });
    }
  }
  if (!session?.auth_id) {
    return errorJson("Sign in to use network access in the IDE.", 401);
  }

  const limit = checkRateLimit(
    `ide-fetch:${session.auth_id}`,
    RateLimitTier.IDE_FETCH
  );
  if (!limit.success) {
    return errorJson("Too many requests. Please wait a moment and try again.", 429);
  }

  const rawUrl = request.nextUrl.searchParams.get("url");
  if (!rawUrl) {
    return errorJson("Missing url parameter.", 400);
  }

  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    return errorJson("Invalid url.", 400);
  }
  if (!isAllowedTarget(target)) {
    return errorJson("This host is not allowed for IDE network requests.", 403);
  }

  const accept = request.headers.get("accept") || "*/*";

  try {
    const resource = await fetchResource(target, accept);
    prefetchGitHubListing(target, resource);

    return new NextResponse(resource.body, {
      status: 200,
      headers: {
        "Content-Type": resource.contentType,
        "Content-Length": String(resource.body.byteLength),
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof ProxyRequestError) {
      return errorJson(error.message, error.status);
    }
    console.error("IDE fetch proxy error:", error);
    return errorJson("Couldn't reach the remote server.", 502);
  }
}
