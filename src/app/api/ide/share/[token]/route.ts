import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, getRequestIdentifier, RateLimitTier } from "@/lib/rate-limit";
import { isIdeUuid } from "@/lib/ide-cloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function parseTimestamp(value: unknown): number {
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

export async function GET(
  request: NextRequest,
  { params }: { params: { token: string } }
) {
  const token = params.token?.toLowerCase();
  if (!isIdeUuid(token)) {
    return noStoreJson({ error: "Shared file not found." }, 404);
  }

  const limit = checkRateLimit(
    `ide-share:read:${getRequestIdentifier(request)}`,
    RateLimitTier.READ
  );
  if (!limit.success) {
    return noStoreJson(
      { error: "Too many requests. Please wait a moment and try again." },
      429
    );
  }

  try {
    const supabaseAdmin = createAdminClient();
    const { data, error } = await supabaseAdmin.rpc(
      "get_shared_ide_file",
      { p_token: token }
    );

    if (error) {
      console.error("Shared IDE file lookup error:", error);
      return noStoreJson({ error: "Shared file not found." }, 404);
    }

    const row = Array.isArray(data) ? data[0] : null;
    if (!row) {
      return noStoreJson({ error: "Shared file not found." }, 404);
    }

    return noStoreJson({
      file: {
        name: typeof row.name === "string" ? row.name : "shared-file.txt",
        content: typeof row.content === "string" ? row.content : "",
        stdin: typeof row.stdin === "string" ? row.stdin : "",
        createdAt: parseTimestamp(row.created_at),
        updatedAt: parseTimestamp(row.updated_at),
      },
    });
  } catch (error) {
    console.error("Shared IDE file lookup exception:", error);
    return noStoreJson({ error: "Shared file not found." }, 404);
  }
}
