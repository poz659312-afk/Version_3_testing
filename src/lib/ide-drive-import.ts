import { getFileExtension } from "./ide-languages";

export const MAX_DRIVE_IDE_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_DRIVE_IDE_IMPORT_LABEL = "2 MB";

export const DRIVE_IDE_IMPORT_EXTENSIONS = new Set([
  ".py",
  ".pyw",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".java",
  ".r",
  ".cpp",
  ".cc",
  ".cxx",
  ".ipynb",
  ".md",
  ".mdx",
  ".txt",
  ".json",
]);

export function isDriveIdeImportSupported(filename: string): boolean {
  return DRIVE_IDE_IMPORT_EXTENSIONS.has(getFileExtension(filename));
}
