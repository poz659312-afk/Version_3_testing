import {
  MAX_IDE_FILES,
  MAX_IDE_FILE_BYTES,
  MAX_IDE_FILE_LABEL,
  cleanIdeFileName,
  getIdeFileNameError,
  type IdeFile,
} from "./ide-files";
import { detectIdeFileType } from "./ide-languages";
import { parseNotebookContent } from "./ide-notebook";

export const MAX_IDE_CLOUD_FILE_BYTES = MAX_IDE_FILE_BYTES;
export const MAX_IDE_STDIN_BYTES = 16 * 1024;
export const MAX_IDE_ACCOUNT_LABEL = "20 MB";
export const MAX_IDE_ACCOUNT_BYTES = 20 * 1024 * 1024;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isIdeUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export interface IdeCloudFileInput {
  id: string;
  name: string;
  content: string;
  stdin: string;
}

export interface IdeCloudRow {
  id: string;
  name: string;
  content: string;
  stdin: string;
  share_enabled: boolean | null;
  share_token: string | null;
  created_at: string;
  updated_at: string;
}

function parseTimestamp(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

export function mapIdeCloudRow(row: IdeCloudRow): IdeFile {
  return {
    id: row.id,
    name: cleanIdeFileName(row.name),
    content: typeof row.content === "string" ? row.content : "",
    stdin: typeof row.stdin === "string" ? row.stdin : "",
    createdAt: parseTimestamp(row.created_at),
    updatedAt: parseTimestamp(row.updated_at),
    shareEnabled: Boolean(row.share_enabled),
    shareToken: row.share_token ?? null,
  };
}

export function normalizeIdeCloudFiles(value: unknown): IdeFile[] {
  if (!Array.isArray(value)) return [];

  const normalized: IdeFile[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  for (const candidate of value) {
    if (normalized.length >= MAX_IDE_FILES) break;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      continue;
    }

    const raw = candidate as Record<string, unknown>;
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const name =
      typeof raw.name === "string" ? cleanIdeFileName(raw.name) : "";

    if (!isIdeUuid(id) || !name) continue;

    const lowerName = name.toLowerCase();
    if (seenIds.has(id) || seenNames.has(lowerName)) continue;

    seenIds.add(id);
    seenNames.add(lowerName);

    normalized.push({
      id,
      name,
      content: typeof raw.content === "string" ? raw.content : "",
      stdin: typeof raw.stdin === "string" ? raw.stdin : "",
      createdAt: parseTimestamp(raw.createdAt),
      updatedAt: parseTimestamp(raw.updatedAt),
      shareEnabled: Boolean(raw.shareEnabled),
      shareToken:
        typeof raw.shareToken === "string" && isIdeUuid(raw.shareToken)
          ? raw.shareToken
          : null,
    });
  }

  return normalized;
}

export function getIdeCloudByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function parseIdeCloudFileInput(raw: unknown): {
  file?: IdeCloudFileInput;
  error?: string;
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "Invalid file payload." };
  }

  const input = raw as Record<string, unknown>;

  if (!isIdeUuid(input.id)) {
    return { error: "One or more files have an invalid id." };
  }

  if (typeof input.name !== "string") {
    return { error: "Invalid file name." };
  }

  if (
    input.name !== input.name.trim() ||
    /[\u0000-\u001f\u007f]/.test(input.name)
  ) {
    return { error: "File names can't contain control characters." };
  }

  const name = cleanIdeFileName(input.name);
  const nameError = getIdeFileNameError(name, []);
  if (nameError) return { error: nameError };

  if (input.content !== undefined && typeof input.content !== "string") {
    return { error: `Invalid content for ${name}.` };
  }
  if (input.stdin !== undefined && typeof input.stdin !== "string") {
    return { error: `Invalid standard input for ${name}.` };
  }

  const content = typeof input.content === "string" ? input.content : "";
  const stdin = typeof input.stdin === "string" ? input.stdin : "";

  if (content.includes("\u0000") || stdin.includes("\u0000")) {
    return { error: `${name} contains a null byte and can't be saved.` };
  }

  if (getIdeCloudByteLength(content) > MAX_IDE_CLOUD_FILE_BYTES) {
    return { error: `${name} is too large. The limit is ${MAX_IDE_FILE_LABEL} per file.` };
  }

  if (getIdeCloudByteLength(stdin) > MAX_IDE_STDIN_BYTES) {
    return { error: `${name} has too much standard input. The limit is 16 KB.` };
  }

  const fileType = detectIdeFileType(name);
  if (fileType.kind === "jupyter" && parseNotebookContent(content) === null) {
    return { error: `${name} is not valid notebook JSON.` };
  }

  return { file: { id: input.id, name, content, stdin } };
}
