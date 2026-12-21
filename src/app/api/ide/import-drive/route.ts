import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerStudentSessionUncached } from "@/lib/auth-server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { checkRateLimit, RateLimitTier } from "@/lib/rate-limit";
import { getAdminDriveClient, getUserAllowedFolderIds } from "@/lib/drive-sharing";
import {
  MAX_DRIVE_IDE_IMPORT_BYTES,
  MAX_DRIVE_IDE_IMPORT_LABEL,
  isDriveIdeImportSupported,
} from "@/lib/ide-drive-import";
import {
  MAX_IDE_FILES,
  getAvailableIdeFileName,
} from "@/lib/ide-files";
import {
  MAX_IDE_ACCOUNT_LABEL,
  mapIdeCloudRow,
  type IdeCloudRow,
} from "@/lib/ide-cloud";
import { parseNotebookContent } from "@/lib/ide-notebook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]{10,200}$/;
const SELECT_COLUMNS =
  "id, name, content, stdin, share_enabled, share_token, created_at, updated_at";

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * A deterministic UUID gives us duplicate prevention without a schema change:
 * the same user importing the same Drive file always resolves to the same IDE
 * file id, while different users/files resolve to different ids.
 */
function deterministicImportedFileId(ownerId: string, driveFileId: string) {
  const bytes = createHash("sha256")
    .update(`chameleon-drive-ide-import:v1:${ownerId}:${driveFileId}`)
    .digest()
    .subarray(0, 16);

  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = bytes.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

async function hasDriveAccess(
  drive: Awaited<ReturnType<typeof getAdminDriveClient>>,
  initialParents: string[],
  allowedFolderIds: string[]
): Promise<boolean> {
  const allowed = new Set(allowedFolderIds);
  if (allowed.size === 0) return false;

  const queue = initialParents.map((id) => ({ id, depth: 0 }));
  const visited = new Set<string>();

  while (queue.length > 0 && visited.size < 100) {
    const current = queue.shift();
    if (!current || visited.has(current.id) || current.depth > 20) continue;
    visited.add(current.id);

    if (allowed.has(current.id)) return true;
    if (current.depth === 20) continue;

    try {
      const response = await drive.files.get({
        fileId: current.id,
        fields: "id, parents",
        supportsAllDrives: true,
      });
      for (const parentId of response.data.parents ?? []) {
        if (!visited.has(parentId)) {
          queue.push({ id: parentId, depth: current.depth + 1 });
        }
      }
    } catch {
      // Fail closed: an unreadable ancestor cannot prove access.
      return false;
    }
  }

  return false;
}

async function downloadDriveFile(
  drive: Awaited<ReturnType<typeof getAdminDriveClient>>,
  fileId: string
): Promise<Buffer> {
  const response = await drive.files.get(
    {
      fileId,
      alt: "media",
      supportsAllDrives: true,
    },
    { responseType: "stream" }
  );

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of response.data as AsyncIterable<unknown>) {
    const buffer = Buffer.isBuffer(chunk)
      ? chunk
      : Buffer.from(chunk as ArrayBuffer);
    totalBytes += buffer.byteLength;
    if (totalBytes > MAX_DRIVE_IDE_IMPORT_BYTES) {
      const stream = response.data as { destroy?: () => void };
      stream.destroy?.();
      throw new Error("DRIVE_IDE_IMPORT_TOO_LARGE");
    }
    chunks.push(buffer);
  }

  return Buffer.concat(chunks, totalBytes);
}

function decodeTextFile(bytes: Buffer): string | null {
  try {
    const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (content.includes("\u0000")) return null;

    // Reject clearly binary payloads while allowing ordinary whitespace and
    // the escape character occasionally present in terminal-oriented code.
    let controlCharacters = 0;
    for (const character of content) {
      const code = character.charCodeAt(0);
      if (
        code < 32 &&
        character !== "\n" &&
        character !== "\r" &&
        character !== "\t" &&
        character !== "\f" &&
        character !== "\u001b"
      ) {
        controlCharacters += 1;
      }
    }
    if (controlCharacters > 0 && controlCharacters / Math.max(content.length, 1) > 0.01) {
      return null;
    }

    return content.replace(/^\uFEFF/, "");
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const session = await getServerStudentSessionUncached();
  if (!session?.auth_id) {
    return noStoreJson({ error: "Sign in to open this file in the IDE." }, 401);
  }

  const limit = checkRateLimit(
    `ide-import-drive:${session.auth_id}`,
    RateLimitTier.WRITE
  );
  if (!limit.success) {
    return noStoreJson(
      { error: "Too many IDE imports. Please wait a moment and try again." },
      429
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const fileId =
      body && typeof body === "object" && !Array.isArray(body)
        ? (body as Record<string, unknown>).fileId
        : null;

    if (typeof fileId !== "string" || !DRIVE_ID_PATTERN.test(fileId)) {
      return noStoreJson({ error: "Invalid Drive file." }, 400);
    }

    const drive = await getAdminDriveClient(session.auth_id);
    const metadataResponse = await drive.files.get({
      fileId,
      fields: "id, name, mimeType, size, parents, trashed",
      supportsAllDrives: true,
    });
    const metadata = metadataResponse.data;
    const name = typeof metadata.name === "string" ? metadata.name : "";
    const mimeType =
      typeof metadata.mimeType === "string" ? metadata.mimeType : "";

    if (
      metadata.trashed ||
      mimeType === "application/vnd.google-apps.folder" ||
      mimeType.startsWith("application/vnd.google-apps.")
    ) {
      return noStoreJson(
        { error: "This Drive item can't be opened in the IDE." },
        400
      );
    }

    if (!isDriveIdeImportSupported(name)) {
      return noStoreJson(
        { error: "This file type isn't supported in the IDE yet." },
        400
      );
    }

    const declaredSize = Number(metadata.size);
    if (
      Number.isFinite(declaredSize) &&
      declaredSize > MAX_DRIVE_IDE_IMPORT_BYTES
    ) {
      return noStoreJson(
        {
          error: `This file is too large to import from Drive. The limit is ${MAX_DRIVE_IDE_IMPORT_LABEL}.`,
        },
        413
      );
    }

    const allowedFolderIds = await getUserAllowedFolderIds(session.auth_id);
    const allowed = await hasDriveAccess(
      drive,
      Array.isArray(metadata.parents) ? metadata.parents : [],
      allowedFolderIds
    );
    if (!allowed) {
      return noStoreJson(
        { error: "You don't have access to this Drive file." },
        403
      );
    }

    const supabase = await createServerSupabaseClient();
    const importedFileId = deterministicImportedFileId(session.auth_id, fileId);

    const { data: existingImported, error: existingImportedError } = await supabase
      .from("ide_files")
      .select(SELECT_COLUMNS)
      .eq("id", importedFileId)
      .eq("owner_id", session.auth_id)
      .maybeSingle();

    if (existingImportedError) {
      console.error("Drive IDE import lookup error:", existingImportedError);
      return noStoreJson(
        { error: "Couldn't open this file in the IDE. Try again." },
        500
      );
    }

    if (existingImported) {
      return noStoreJson({
        file: mapIdeCloudRow(existingImported as IdeCloudRow),
        alreadyImported: true,
      });
    }

    const { data: existingData, error: existingError } = await supabase
      .from("ide_files")
      .select("id, name")
      .eq("owner_id", session.auth_id);

    if (existingError) {
      console.error("Drive IDE import workspace lookup error:", existingError);
      return noStoreJson(
        { error: "Couldn't open this file in the IDE. Try again." },
        500
      );
    }

    const existing = (existingData ?? []) as Array<{ id: string; name: string }>;
    if (existing.length >= MAX_IDE_FILES) {
      return noStoreJson(
        { error: `You can keep up to ${MAX_IDE_FILES} files in the workspace.` },
        400
      );
    }

    let bytes: Buffer;
    try {
      bytes = await downloadDriveFile(drive, fileId);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "DRIVE_IDE_IMPORT_TOO_LARGE"
      ) {
        return noStoreJson(
          {
            error: `This file is too large to import from Drive. The limit is ${MAX_DRIVE_IDE_IMPORT_LABEL}.`,
          },
          413
        );
      }
      throw error;
    }

    const content = decodeTextFile(bytes);
    if (content === null) {
      return noStoreJson(
        { error: "This file doesn't look like a valid text or code file." },
        400
      );
    }

    if (
      name.toLowerCase().endsWith(".ipynb") &&
      parseNotebookContent(content) === null
    ) {
      return noStoreJson(
        { error: "This notebook isn't valid Jupyter notebook JSON." },
        400
      );
    }

    // Retry only name collisions. The deterministic id makes concurrent
    // imports of the same Drive file converge on one row.
    let knownFiles = existing;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const nextName = getAvailableIdeFileName(name, knownFiles);
      const { data: inserted, error: insertError } = await supabase
        .from("ide_files")
        .insert({
          id: importedFileId,
          owner_id: session.auth_id,
          name: nextName,
          content,
          stdin: "",
        })
        .select(SELECT_COLUMNS)
        .single();

      if (!insertError && inserted) {
        return noStoreJson(
          {
            file: mapIdeCloudRow(inserted as IdeCloudRow),
            alreadyImported: false,
          },
          201
        );
      }

      if (insertError?.code === "23505") {
        const { data: concurrentImport } = await supabase
          .from("ide_files")
          .select(SELECT_COLUMNS)
          .eq("id", importedFileId)
          .eq("owner_id", session.auth_id)
          .maybeSingle();

        if (concurrentImport) {
          return noStoreJson({
            file: mapIdeCloudRow(concurrentImport as IdeCloudRow),
            alreadyImported: true,
          });
        }

        const { data: refreshed } = await supabase
          .from("ide_files")
          .select("id, name")
          .eq("owner_id", session.auth_id);
        knownFiles = (refreshed ?? knownFiles) as Array<{
          id: string;
          name: string;
        }>;
        continue;
      }

      if (
        insertError?.code === "23514" &&
        /quota/i.test(insertError.message ?? "")
      ) {
        return noStoreJson(
          {
            error: `Cloud storage quota exceeded (${MAX_IDE_ACCOUNT_LABEL} per account). Delete some files and try again.`,
          },
          413
        );
      }

      console.error("Drive IDE import insert error:", insertError);
      return noStoreJson(
        { error: "Couldn't open this file in the IDE. Try again." },
        500
      );
    }

    return noStoreJson(
      { error: "A file with that name already exists. Try again." },
      409
    );
  } catch (error) {
    console.error("Drive IDE import error:", error);
    return noStoreJson(
      { error: "Couldn't open this file in the IDE. Try again." },
      500
    );
  }
}
