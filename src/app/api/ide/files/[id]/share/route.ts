import { NextRequest, NextResponse } from "next/server";
import { getServerStudentSessionUncached } from "@/lib/auth-server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { checkRateLimit, RateLimitTier } from "@/lib/rate-limit";
import { isIdeUuid } from "@/lib/ide-cloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerStudentSessionUncached();
  if (!session?.auth_id) {
    return noStoreJson({ error: "Sign in to manage sharing." }, 401);
  }

  const fileId = params.id?.toLowerCase();
  if (!isIdeUuid(fileId)) {
    return noStoreJson({ error: "Invalid file id." }, 400);
  }

  const limit = checkRateLimit(
    `ide-files:share:${session.auth_id}`,
    RateLimitTier.WRITE
  );
  if (!limit.success) {
    return noStoreJson(
      { error: "Too many requests. Please wait a moment and try again." },
      429
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const enabled =
      body && typeof body === "object" && !Array.isArray(body)
        ? (body as Record<string, unknown>).enabled
        : null;

    if (typeof enabled !== "boolean") {
      return noStoreJson({ error: "Share state must be true or false." }, 400);
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("set_ide_file_share", {
      p_file_id: fileId,
      p_enabled: enabled,
    });

    if (error) {
      if (error.code === "28000") {
        return noStoreJson({ error: "Sign in to manage sharing." }, 401);
      }
      console.error("IDE share update error:", error);
      return noStoreJson(
        { error: "Couldn't update sharing for this file." },
        500
      );
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return noStoreJson(
        { error: "File not found or you don't have permission to share it." },
        404
      );
    }

    return noStoreJson({
      id: row.out_file_id,
      shareEnabled: Boolean(row.out_share_enabled),
      shareToken: row.out_share_token ?? null,
    });
  } catch (error) {
    console.error("IDE share update exception:", error);
    return noStoreJson(
      { error: "Couldn't update sharing for this file." },
      500
    );
  }
}
