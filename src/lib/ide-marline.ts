import {
  MAX_IDE_FILES,
  cleanIdeFileName,
  createIdeFile,
  getIdeFileNameError,
  type IdeFile,
} from "./ide-files";
import {
  createEmptyNotebook,
  createNotebookCell,
  parseNotebookContent,
  serializeNotebookDocument,
} from "./ide-notebook";
import { MAX_IDE_CLOUD_FILE_BYTES } from "./ide-cloud";

export type MarlineNotebookOp = "append" | "insert" | "update";

export type MarlineEditAction =
  | {
      kind: "file";
      file: string;
      content: string;
    }
  | {
      kind: "edit";
      file: string;
      find: string;
      replace: string;
    }
  | {
      kind: "notebook";
      file: string;
      op: MarlineNotebookOp;
      index?: number;
      cellType: "code" | "markdown";
      source: string;
    };

export type MarlineContextScope = "workspace" | "active";

export interface MarlineActionPreview {
  name: string;
  exists: boolean;
  kind: MarlineEditAction["kind"];
  label?: string;
  added: number;
  removed: number;
  previewText: string;
}

export interface MarlineActionResult {
  index: number;
  ok: boolean;
  file: string;
  fileId?: string;
  created?: boolean;
  error?: string;
  added?: number;
  removed?: number;
}

export interface ApplyMarlineResult {
  files: IdeFile[];
  results: MarlineActionResult[];
  applied: number;
}

export const MAX_MARLINE_FILE_BYTES = MAX_IDE_CLOUD_FILE_BYTES;
export const MAX_MARLINE_PREVIEW_CHARS = 1400;

const MAX_MARLINE_FILE_LABEL = `${Math.round(
  MAX_MARLINE_FILE_BYTES / (1024 * 1024)
)} MB`;

function createBlockPattern(): RegExp {
  return /```chameleon:(file|edit|notebook)[^\S\r\n]*[^\n\r]*\r?\n([\s\S]*?)```/g;
}

function countLines(value: string): number {
  if (!value) return 0;
  const normalized = value.replace(/\r\n/g, "\n");
  if (normalized.endsWith("\n")) return normalized.split("\n").length - 1;
  return normalized.split("\n").length;
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function repairControlCharsInJsonStrings(payload: string): string {
  let output = "";
  let inString = false;
  let escaped = false;

  for (const char of payload) {
    if (inString) {
      if (escaped) {
        output += char;
        escaped = false;
        continue;
      }
      if (char === "\\") {
        output += char;
        escaped = true;
        continue;
      }
      if (char === '"') {
        output += char;
        inString = false;
        continue;
      }
      if (char === "\n") {
        output += "\\n";
        continue;
      }
      if (char === "\r") {
        output += "\\r";
        continue;
      }
      if (char === "\t") {
        output += "\\t";
        continue;
      }
      output += char;
      continue;
    }
    if (char === '"') inString = true;
    output += char;
  }

  return output;
}

function parseJsonPayload(payload: string): Record<string, unknown> | null {
  const cleaned = payload
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  for (const candidate of [cleaned, repairControlCharsInJsonStrings(cleaned)]) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try the next repair strategy.
    }
  }
  return null;
}

function pickString(
  record: Record<string, unknown>,
  keys: string[]
): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string") return value;
  }
  return null;
}

export function parseMarlineActions(raw: string): MarlineEditAction[] {
  if (!raw || !raw.includes("```chameleon:")) return [];
  const actions: MarlineEditAction[] = [];

  for (const match of raw.matchAll(createBlockPattern())) {
    const kind = match[1] as "file" | "edit" | "notebook";
    const record = parseJsonPayload(match[2]);
    if (!record) continue;

    const rawFile = pickString(record, ["file", "path", "filename", "name"]);
    if (!rawFile) continue;
    const file = cleanIdeFileName(rawFile.replace(/\\/g, "/").split("/").pop() ?? "");
    if (!file) continue;

    if (kind === "notebook") {
      const rawOp = (pickString(record, ["op", "operation", "action"]) ?? "").toLowerCase();
      const op: MarlineNotebookOp =
        rawOp === "insert"
          ? "insert"
          : rawOp === "update" || rawOp === "replace"
            ? "update"
            : "append";
      const rawType = (pickString(record, ["cell_type", "cellType", "type"]) ?? "").toLowerCase();
      const cellType: "code" | "markdown" =
        rawType === "markdown" || rawType === "md" ? "markdown" : "code";
      const source = pickString(record, ["source", "code", "text", "content"]);
      if (source === null) continue;
      const rawIndex = record.index ?? record.cell_index ?? record.cellIndex ?? record.at;
      let index: number | undefined;
      if (typeof rawIndex === "number" && Number.isFinite(rawIndex)) {
        index = Math.trunc(rawIndex);
      } else if (
        typeof rawIndex === "string" &&
        rawIndex.trim() !== "" &&
        Number.isFinite(Number(rawIndex))
      ) {
        index = Math.trunc(Number(rawIndex));
      }
      actions.push({ kind: "notebook", file, op, index, cellType, source });
      continue;
    }

    if (kind === "edit") {
      const find = pickString(record, ["find", "old", "oldText", "search"]);
      const replace = pickString(record, ["replace", "new", "newText", "replacement"]);
      if (find === null || replace === null || !find.length) continue;
      actions.push({ kind: "edit", file, find, replace });
      continue;
    }

    const content = pickString(record, ["content", "text", "code"]);
    if (content === null) continue;
    actions.push({ kind: "file", file, content });
  }

  return actions;
}

export function getVisibleMarlineText(raw: string): string {
  if (!raw) return "";
  let text = raw.replace(createBlockPattern(), " ");
  const openIndex = text.indexOf("```chameleon:");
  if (openIndex !== -1) text = text.slice(0, openIndex);
  return text.replace(/\n{3,}/g, "\n\n").trim();
}

export function stripMarlineBlocks(raw: string): string {
  return getVisibleMarlineText(raw);
}

export function isMarlineBlockOpen(raw: string): boolean {
  if (!raw) return false;
  let lastIndex = -1;
  for (const match of raw.matchAll(createBlockPattern())) {
    lastIndex = (match.index ?? 0) + match[0].length;
  }
  const openIndex = raw.lastIndexOf("```chameleon:");
  return openIndex > lastIndex;
}

function isValidNotebookContent(content: string): boolean {
  return parseNotebookContent(content) !== null;
}

function applyNotebookAction(
  existingContent: string,
  action: Extract<MarlineEditAction, { kind: "notebook" }>
): { ok: true; content: string } | { ok: false; error: string } {
  let document = parseNotebookContent(existingContent);
  if (!document) {
    if (existingContent.trim()) {
      return { ok: false, error: "This file is not valid Jupyter notebook JSON." };
    }
    document = createEmptyNotebook();
  }

  if (action.op === "update") {
    if (typeof action.index !== "number") {
      return { ok: false, error: "Updating a notebook cell needs a 0-based cell index." };
    }
    if (action.index < 0 || action.index >= document.cells.length) {
      return {
        ok: false,
        error: `Cell ${action.index} does not exist (the notebook has ${document.cells.length} cells).`,
      };
    }
    return {
      ok: true,
      content: serializeNotebookDocument({
        ...document,
        cells: document.cells.map((cell, index) =>
          index === action.index ? { ...cell, source: action.source } : cell
        ),
      }),
    };
  }

  const cell = createNotebookCell(action.cellType);
  cell.source = action.source;
  const cells = [...document.cells];
  const insertAt =
    action.op === "insert" && typeof action.index === "number"
      ? Math.max(0, Math.min(action.index, cells.length))
      : cells.length;
  cells.splice(insertAt, 0, cell);
  return { ok: true, content: serializeNotebookDocument({ ...document, cells }) };
}

export function getMarlineActionPreview(
  action: MarlineEditAction,
  files: IdeFile[]
): MarlineActionPreview {
  const existing = files.find(
    (file) => file.name.toLowerCase() === action.file.toLowerCase()
  );
  let nextContent = "";
  let added = 0;
  let removed = 0;
  let label: string | undefined;

  if (action.kind === "notebook") {
    const outcome = applyNotebookAction(existing?.content ?? "", action);
    nextContent = outcome.ok ? outcome.content : action.source;
    added = countLines(action.source);
    label =
      action.op === "insert"
        ? "Insert cell"
        : action.op === "update"
          ? "Update cell"
          : "Add cell";
    if (action.op === "update" && typeof action.index === "number" && existing) {
      const document = parseNotebookContent(existing.content);
      removed = countLines(document?.cells[action.index]?.source ?? "");
    }
  } else if (action.kind === "edit") {
    const find = action.find.replace(/\r\n/g, "\n");
    const replace = action.replace.replace(/\r\n/g, "\n");
    added = countLines(replace);
    removed = countLines(find);
    const source = (existing?.content ?? "").replace(/\r\n/g, "\n");
    nextContent = source.includes(find)
      ? source.replace(find, replace)
      : replace;
  } else {
    nextContent = action.content;
    added = countLines(action.content);
    removed = existing ? countLines(existing.content) : 0;
  }

  return {
    name: action.file,
    exists: Boolean(existing),
    kind: action.kind,
    label,
    added,
    removed,
    previewText:
      nextContent.length > MAX_MARLINE_PREVIEW_CHARS
        ? `${nextContent.slice(0, MAX_MARLINE_PREVIEW_CHARS)}\n…`
        : nextContent,
  };
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let position = 0;
  while (position <= haystack.length) {
    const found = haystack.indexOf(needle, position);
    if (found === -1) break;
    count += 1;
    position = found + needle.length;
    if (count > 1) break;
  }
  return count;
}

export function applyMarlineEdits(
  files: IdeFile[],
  actions: MarlineEditAction[]
): ApplyMarlineResult {
  const now = Date.now();
  const next: IdeFile[] = files.map((file) => ({ ...file }));
  const results: MarlineActionResult[] = [];

  actions.forEach((action, index) => {
    const name = cleanIdeFileName(action.file.replace(/[\\/]/g, "-"));
    const fail = (error: string) => {
      results.push({ index, ok: false, file: name, error });
    };

    if (!name) {
      fail("Marline proposed a change without a valid file name.");
      return;
    }

    const existingIndex = next.findIndex(
      (file) => file.name.toLowerCase() === name.toLowerCase()
    );

    if (action.kind === "notebook") {
      if (!name.toLowerCase().endsWith(".ipynb")) {
        fail("Notebook cell actions only work on .ipynb files.");
        return;
      }
      if (existingIndex !== -1) {
        const target = next[existingIndex];
        const previousDocument = parseNotebookContent(target.content);
        const outcome = applyNotebookAction(target.content, action);
        if (!outcome.ok) {
          fail(outcome.error);
          return;
        }
        if (byteLength(outcome.content) > MAX_MARLINE_FILE_BYTES) {
          fail(`"${name}" would exceed the ${MAX_MARLINE_FILE_LABEL} file limit.`);
          return;
        }
        next[existingIndex] = { ...target, content: outcome.content, updatedAt: now };
        const removed =
          action.op === "update" && typeof action.index === "number"
            ? countLines(previousDocument?.cells[action.index]?.source ?? "")
            : 0;
        results.push({
          index,
          ok: true,
          file: name,
          fileId: target.id,
          created: false,
          added: countLines(action.source),
          removed,
        });
        return;
      }

      if (next.length >= MAX_IDE_FILES) {
        fail(`Your workspace already has the maximum of ${MAX_IDE_FILES} files.`);
        return;
      }
      const nameError = getIdeFileNameError(name, next);
      if (nameError) {
        fail(nameError);
        return;
      }
      const created = createIdeFile(name);
      const outcome = applyNotebookAction(created.content, action);
      if (!outcome.ok) {
        fail(outcome.error);
        return;
      }
      created.content = outcome.content;
      next.push(created);
      results.push({
        index,
        ok: true,
        file: created.name,
        fileId: created.id,
        created: true,
        added: countLines(action.source),
        removed: 0,
      });
      return;
    }

    if (action.kind === "edit") {
      if (existingIndex === -1) {
        fail(`"${name}" was not found in your workspace.`);
        return;
      }
      const target = next[existingIndex];
      const source = target.content.replace(/\r\n/g, "\n");
      const find = action.find.replace(/\r\n/g, "\n");
      const replace = action.replace.replace(/\r\n/g, "\n");
      if (!find.trim()) {
        fail("Marline proposed an empty search snippet.");
        return;
      }
      const matches = countOccurrences(source, find);
      if (matches === 0) {
        fail(`The snippet Marline tried to edit was not found in "${name}". Ask Marline to re-read the file.`);
        return;
      }
      if (matches > 1) {
        fail(`Marline's edit matched more than one place in "${name}". Ask Marline for a more specific change.`);
        return;
      }
      const position = source.indexOf(find);
      const updatedContent =
        source.slice(0, position) + replace + source.slice(position + find.length);
      if (byteLength(updatedContent) > MAX_MARLINE_FILE_BYTES) {
        fail(`"${name}" would exceed the ${MAX_MARLINE_FILE_LABEL} file limit.`);
        return;
      }
      if (name.toLowerCase().endsWith(".ipynb") && !isValidNotebookContent(updatedContent)) {
        fail(`Marline's edit would break the notebook JSON in "${name}". Ask Marline to rewrite the notebook using a full file block.`);
        return;
      }
      next[existingIndex] = { ...target, content: updatedContent, updatedAt: now };
      results.push({
        index,
        ok: true,
        file: name,
        fileId: target.id,
        created: false,
        added: countLines(replace),
        removed: countLines(find),
      });
      return;
    }

    if (byteLength(action.content) > MAX_MARLINE_FILE_BYTES) {
      fail(`"${name}" exceeds the ${MAX_MARLINE_FILE_LABEL} file limit.`);
      return;
    }
    if (name.toLowerCase().endsWith(".ipynb") && !isValidNotebookContent(action.content)) {
      fail(`"${name}" must be valid Jupyter notebook JSON.`);
      return;
    }

    if (existingIndex !== -1) {
      const target = next[existingIndex];
      next[existingIndex] = { ...target, content: action.content, updatedAt: now };
      results.push({
        index,
        ok: true,
        file: name,
        fileId: target.id,
        created: false,
        added: countLines(action.content),
        removed: countLines(target.content),
      });
      return;
    }

    if (next.length >= MAX_IDE_FILES) {
      fail(`Your workspace already has the maximum of ${MAX_IDE_FILES} files.`);
      return;
    }
    const nameError = getIdeFileNameError(name, next);
    if (nameError) {
      fail(nameError);
      return;
    }
    const created = createIdeFile(name);
    created.content = action.content;
    next.push(created);
    results.push({
      index,
      ok: true,
      file: created.name,
      fileId: created.id,
      created: true,
      added: countLines(action.content),
      removed: 0,
    });
  });

  return {
    files: next,
    results,
    applied: results.filter((result) => result.ok).length,
  };
}

export function buildMarlineContextFiles(
  files: IdeFile[],
  activeFileId: string | null,
  scope: MarlineContextScope
): { activeFile: string | null; files: Array<{ name: string; content: string }> } {
  const activeFile = files.find((file) => file.id === activeFileId) ?? null;
  const selected =
    scope === "active" ? (activeFile ? [activeFile] : []) : files;
  return {
    activeFile: activeFile?.name ?? null,
    files: selected.map((file) => ({ name: file.name, content: file.content })),
  };
}

export function summarizeMarlineApplyResults(
  results: MarlineActionResult[]
): string {
  const applied = results.filter((result) => result.ok);
  const failed = results.filter((result) => !result.ok);
  if (applied.length === 0 && failed.length === 0) return "";
  const appliedText =
    applied.length === 1
      ? `Updated ${applied[0].file}`
      : `Updated ${applied.length} files`;
  if (failed.length === 0) return appliedText;
  if (applied.length === 0) return failed[0].error ?? "Could not apply Marline's changes.";
  return `${appliedText} · ${failed.length} change${failed.length === 1 ? "" : "s"} skipped`;
}
