import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerStudentSessionUncached } from "@/lib/auth-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { checkRateLimit, RateLimitTier } from "@/lib/rate-limit";
import {
  MAX_IDE_FILES,
  getAvailableIdeFileName,
} from "@/lib/ide-files";
import {
  isIdeUuid,
  mapIdeCloudRow,
  type IdeCloudRow,
} from "@/lib/ide-cloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(
  _request: NextRequest,
  { params }: { params: { token: string } }
) {
  const session = await getServerStudentSessionUncached();
  if (!session?.auth_id) {
    return noStoreJson(
      { error: "Sign in to copy this file into your workspace." },
      401
    );
  }

  const token = params.token?.toLowerCase();
  if (!isIdeUuid(token)) {
    return noStoreJson({ error: "Shared file not found." }, 404);
  }

  const limit = checkRateLimit(
    `ide-share:copy:${session.auth_id}`,
    RateLimitTier.WRITE
  );
  if (!limit.success) {
    return noStoreJson(
      { error: "Too many requests. Please wait a moment and try again." },
      429
    );
  }

  try {
    const supabaseAdmin = createAdminClient();
    const { data: sharedData, error: sharedError } = await supabaseAdmin.rpc(
      "get_shared_ide_file",
      { p_token: token }
    );

    if (sharedError) {
      console.error("Shared IDE copy lookup error:", sharedError);
      return noStoreJson({ error: "Shared file not found." }, 404);
    }

    const shared = Array.isArray(sharedData) ? sharedData[0] : null;
    if (!shared) {
      return noStoreJson({ error: "Shared file not found." }, 404);
    }

    const supabase = await createServerSupabaseClient();
    const { data: existingData, error: existingError } = await supabase
      .from("ide_files")
      .select("id, name")
      .eq("owner_id", session.auth_id);

    if (existingError) {
      console.error("IDE copy existing files error:", existingError);
      return noStoreJson({ error: "Couldn't copy this file. Try again." }, 500);
    }

    const existing = (existingData ?? []) as Array<{ id: string; name: string }>;
    if (existing.length >= MAX_IDE_FILES) {
      return noStoreJson(
        { error: `You can keep up to ${MAX_IDE_FILES} files in the workspace.` },
        400
      );
    }

    const sharedName =
      typeof shared.name === "string" ? shared.name : "shared-file.txt";
    const nextName = getAvailableIdeFileName(
      sharedName,
      existing
    );
    const content = typeof shared.content === "string" ? shared.content : "";
    const stdin = typeof shared.stdin === "string" ? shared.stdin : "";

    const { data: inserted, error: insertError } = await supabase
      .from("ide_files")
      .insert({
        id: randomUUID(),
        owner_id: session.auth_id,
        name: nextName,
        content,
        stdin,
      })
      .select(
        "id, name, content, stdin, share_enabled, share_token, created_at, updated_at"
      )
      .single();

    if (insertError || !inserted) {
      if (insertError?.code === "23514" && /quota/i.test(insertError.message ?? "")) {
        return noStoreJson(
          {
            error:
              "Cloud storage quota exceeded (10 MB per account). Delete some files and try again.",
          },
          413
        );
      }
      if (insertError?.code === "23505") {
        return noStoreJson(
          { error: "A file with that name already exists. Try again." },
          409
        );
      }
      console.error("IDE copy insert error:", insertError);
      return noStoreJson({ error: "Couldn't copy this file. Try again." }, 500);
    }

    return noStoreJson(
      { file: mapIdeCloudRow(inserted as IdeCloudRow) },
      201
    );
  } catch (error) {
    console.error("IDE copy exception:", error);
    return noStoreJson({ error: "Couldn't copy this file. Try again." }, 500);
  }
}
