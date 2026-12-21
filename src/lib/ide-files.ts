import { detectIdeFileType } from "./ide-languages";
import { createEmptyNotebookContent } from "./ide-notebook";
import { createIdeFileTemplate } from "./ide-templates";

export interface IdeFile {
  id: string;
  name: string;
  content: string;
  stdin: string;
  createdAt: number;
  updatedAt: number;
  shareEnabled?: boolean;
  shareToken?: string | null;
}

export const MAX_IDE_FILES = 100;
export const MAX_IDE_FILE_MB = 10;
export const MAX_IDE_FILE_BYTES = MAX_IDE_FILE_MB * 1024 * 1024;
export const MAX_IMPORT_FILE_BYTES = MAX_IDE_FILE_BYTES;
export const MAX_IDE_FILE_LABEL = `${MAX_IDE_FILE_MB} MB`;

export function createIdeFileId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function cleanIdeFileName(rawName: string): string {
  return rawName.trim().replace(/[\u0000-\u001f\u007f]/g, "");
}

export function getIdeFileNameError(
  rawName: string,
  files: IdeFile[],
  ignoreId?: string
): string | null {
  const name = cleanIdeFileName(rawName);

  if (!name) return "Enter a file name.";
  if (/[\\/]/.test(name)) {
    return "Use a file name without folders.";
  }
  if (name.length > 80) {
    return "Keep the file name under 80 characters.";
  }
  if (name === "." || name === "..") {
    return "Choose a valid file name.";
  }

  const duplicate = files.some(
    (file) =>
      file.id !== ignoreId && file.name.toLowerCase() === name.toLowerCase()
  );

  if (duplicate) {
    return "A file with that name already exists.";
  }

  return null;
}

export interface CreateIdeFileOptions {
  withTemplate?: boolean;
}

export function createIdeFile(
  rawName: string,
  options: CreateIdeFileOptions = {}
): IdeFile {
  const name = cleanIdeFileName(rawName);
  const fileType = detectIdeFileType(name);
  const withTemplate = options.withTemplate !== false;
  const now = Date.now();

  return {
    id: createIdeFileId(),
    name,
    content: withTemplate ? createIdeFileTemplate(name, fileType) : "",
    stdin: "",
    createdAt: now,
    updatedAt: now,
  };
}

function splitFileName(name: string): { stem: string; extension: string } {
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return { stem: name, extension: "" };
  return { stem: name.slice(0, dot), extension: name.slice(dot) };
}

function normalizeImportFileName(rawName: string): string {
  let name = cleanIdeFileName(rawName).replace(/[\\/]/g, "-");
  if (!name) name = "imported.txt";

  if (name.length > 80) {
    const { stem, extension } = splitFileName(name);
    const maxStemLength = Math.max(1, 80 - extension.length);
    name = `${stem.slice(0, maxStemLength)}${extension}`;
  }

  return name;
}

export function getAvailableIdeFileName(
  rawName: string,
  files: ReadonlyArray<{ name: string }>
): string {
  const baseName = normalizeImportFileName(rawName);
  const existingNames = new Set(files.map((file) => file.name.toLowerCase()));

  if (!existingNames.has(baseName.toLowerCase())) return baseName;

  const { stem, extension } = splitFileName(baseName);
  for (let index = 1; index < 10_000; index += 1) {
    const suffix = ` (${index})`;
    const maxStemLength = Math.max(1, 80 - extension.length - suffix.length);
    const candidate = `${stem.slice(0, maxStemLength)}${suffix}${extension}`;
    if (!existingNames.has(candidate.toLowerCase())) return candidate;
  }

  return `${Date.now()}-${baseName}`.slice(0, 80);
}

export function createImportedIdeFile(
  rawName: string,
  content: string
): IdeFile {
  const file = createIdeFile(rawName, { withTemplate: false });
  const fileType = detectIdeFileType(file.name);

  return {
    ...file,
    content:
      fileType.kind === "jupyter" && !content.trim()
        ? createEmptyNotebookContent()
        : content,
  };
}

export function normalizePersistedFiles(value: unknown): IdeFile[] {
  if (!Array.isArray(value)) return [];

  const normalized: IdeFile[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const now = Date.now();

  for (const candidate of value) {
    if (normalized.length >= MAX_IDE_FILES) break;
    if (!candidate || typeof candidate !== "object") continue;

    const raw = candidate as Record<string, unknown>;
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    const name =
      typeof raw.name === "string" ? cleanIdeFileName(raw.name) : "";

    if (!id || !name) continue;

    const normalizedName = name.toLowerCase();
    if (seenIds.has(id) || seenNames.has(normalizedName)) continue;

    seenIds.add(id);
    seenNames.add(normalizedName);

    normalized.push({
      id,
      name,
      content: typeof raw.content === "string" ? raw.content : "",
      stdin: typeof raw.stdin === "string" ? raw.stdin : "",
      createdAt: typeof raw.createdAt === "number" ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : now,
    });
  }

  return normalized;
}
