import { NextRequest, NextResponse } from "next/server";
import { getServerStudentSessionUncached } from "@/lib/auth-server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { checkRateLimit, RateLimitTier } from "@/lib/rate-limit";
import { MAX_IDE_FILES, MAX_IDE_FILE_LABEL } from "@/lib/ide-files";
import { getIdeErrorMessage } from "@/lib/ide-errors";
import {
  MAX_IDE_ACCOUNT_BYTES,
  MAX_IDE_ACCOUNT_LABEL,
  getIdeCloudByteLength,
  isIdeUuid,
  mapIdeCloudRow,
  normalizeIdeCloudFiles,
  parseIdeCloudFileInput,
  type IdeCloudRow,
} from "@/lib/ide-cloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SELECT_COLUMNS =
  "id, name, content, stdin, share_enabled, share_token, created_at, updated_at";

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function mapSaveRpcError(error: unknown) {
  const record =
    error && typeof error === "object"
      ? (error as Record<string, unknown>)
      : {};
  const code = typeof record.code === "string" ? record.code : "";
  const message = getIdeErrorMessage(record.message ?? error, "");

  if (code === "28000") {
    return noStoreJson({ error: "Sign in to save your workspace." }, 401);
  }
  if (code === "42501" || code === "P0002") {
    return noStoreJson(
      { error: "You don't have permission to modify one or more files." },
      403
    );
  }
  if (code === "23514" && /quota/i.test(message)) {
    return noStoreJson(
      {
        error: `Cloud storage quota exceeded (${MAX_IDE_ACCOUNT_LABEL} per account). Delete some files or reduce notebook outputs.`,
      },
      413
    );
  }
  if (code === "23514" && /content_size|too large|size/i.test(message)) {
    return noStoreJson(
      {
        error: `A file is too large to save. The limit is ${MAX_IDE_FILE_LABEL} per file.`,
      },
      413
    );
  }
  if (code === "PGRST202" || code === "42883") {
    return noStoreJson(
      { error: "Cloud save is unavailable right now. Please try again later." },
      503
    );
  }
  if (code === "23514" || code === "22023") {
    return noStoreJson(
      { error: "One or more files are invalid and couldn't be saved." },
      400
    );
  }
  if (code === "54000") {
    return noStoreJson(
      { error: `You can keep up to ${MAX_IDE_FILES} files in the workspace.` },
      400
    );
  }
  if (code === "23505") {
    if (/pkey/i.test(message)) {
      return noStoreJson(
        { error: "A file id conflict occurred. Reload the page and try again." },
        409
      );
    }
    return noStoreJson(
      { error: "A file with that name already exists in your workspace." },
      409
    );
  }

  console.error("IDE workspace save RPC error:", error);
  return noStoreJson({ error: "Couldn't save your workspace. Try again." }, 500);
}

export async function GET() {
  const session = await getServerStudentSessionUncached();
  if (!session?.auth_id) {
    return noStoreJson({ error: "Sign in to access your workspace." }, 401);
  }

  const limit = checkRateLimit(
    `ide-files:read:${session.auth_id}`,
    RateLimitTier.READ
  );
  if (!limit.success) {
    return noStoreJson(
      { error: "Too many requests. Please wait a moment and try again." },
      429
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("ide_files")
      .select(SELECT_COLUMNS)
      .eq("owner_id", session.auth_id)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("IDE files load error:", error);
      return noStoreJson(
        { error: "Couldn't load your cloud workspace. Try again." },
        500
      );
    }

    const files = normalizeIdeCloudFiles(
      ((data ?? []) as IdeCloudRow[]).map(mapIdeCloudRow)
    );

    return noStoreJson({ files });
  } catch (error) {
    console.error("IDE files load exception:", error);
    return noStoreJson(
      { error: "Couldn't load your cloud workspace. Try again." },
      500
    );
  }
}

export async function PUT(request: NextRequest) {
  const session = await getServerStudentSessionUncached();
  if (!session?.auth_id) {
    return noStoreJson({ error: "Sign in to save your workspace." }, 401);
  }

  const limit = checkRateLimit(
    `ide-files:write:${session.auth_id}`,
    RateLimitTier.WRITE
  );
  if (!limit.success) {
    return noStoreJson(
      { error: "Too many saves. Please wait a moment and try again." },
      429
    );
  }

  try {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_IDE_ACCOUNT_BYTES * 3
    ) {
      return noStoreJson(
        { error: `Cloud storage quota exceeded (${MAX_IDE_ACCOUNT_LABEL} per account).` },
        413
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return noStoreJson({ error: "Invalid request body." }, 400);
    }

    const raw = body as Record<string, unknown>;
    const rawFiles = raw.files;
    const rawDeleted = raw.deletedIds;

    if (!Array.isArray(rawFiles)) {
      return noStoreJson({ error: "Invalid files payload." }, 400);
    }
    if (rawFiles.length > MAX_IDE_FILES) {
      return noStoreJson(
        { error: `You can keep up to ${MAX_IDE_FILES} files in the workspace.` },
        400
      );
    }

    if (rawDeleted !== undefined) {
      if (
        !Array.isArray(rawDeleted) ||
        rawDeleted.length > MAX_IDE_FILES ||
        rawDeleted.some((id) => !isIdeUuid(id))
      ) {
        return noStoreJson({ error: "Invalid delete list." }, 400);
      }
    }

    const deletedIds = Array.from(
      new Set(((rawDeleted ?? []) as string[]).map((id) => id.toLowerCase()))
    );
    const deletedSet = new Set(deletedIds);

    const parsedFiles = [];
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    let totalBytes = 0;

    for (const rawFile of rawFiles) {
      const parsed = parseIdeCloudFileInput(rawFile);
      if (parsed.error || !parsed.file) {
        return noStoreJson({ error: parsed.error ?? "Invalid file." }, 400);
      }

      const fileId = parsed.file.id.toLowerCase();
      const lowerName = parsed.file.name.toLowerCase();

      if (seenIds.has(fileId)) {
        return noStoreJson({ error: "Duplicate file id in request." }, 400);
      }
      if (seenNames.has(lowerName)) {
        return noStoreJson(
          { error: "A file with that name already exists in your workspace." },
          409
        );
      }
      if (deletedSet.has(fileId)) {
        return noStoreJson(
          { error: "A file can't be saved and deleted at the same time." },
          400
        );
      }

      seenIds.add(fileId);
      seenNames.add(lowerName);
      totalBytes +=
        getIdeCloudByteLength(parsed.file.content) +
        getIdeCloudByteLength(parsed.file.stdin);

      if (totalBytes > MAX_IDE_ACCOUNT_BYTES) {
        return noStoreJson(
          { error: `Cloud storage quota exceeded (${MAX_IDE_ACCOUNT_LABEL} per account).` },
          413
        );
      }

      parsedFiles.push({ ...parsed.file, id: fileId });
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("save_ide_workspace", {
      p_files: parsedFiles,
      p_deleted_ids: deletedIds,
    });

    if (error) {
      return mapSaveRpcError(error);
    }

    const rows = Array.isArray(data) ? (data as IdeCloudRow[]) : [];
    const files = normalizeIdeCloudFiles(rows.map(mapIdeCloudRow));

    return noStoreJson({ files, savedAt: Date.now() });
  } catch (error) {
    console.error("IDE workspace save exception:", error);
    return noStoreJson(
      { error: "Couldn't save your workspace. Try again." },
      500
    );
  }
}
