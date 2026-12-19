export type NotebookCellType = "code" | "markdown" | "raw";

export interface NotebookCell {
  id?: string;
  cell_type: NotebookCellType;
  metadata: Record<string, unknown>;
  source: string;
  execution_count?: number | null;
  outputs?: unknown[];
  [key: string]: unknown;
}

export interface NotebookDocument {
  cells: NotebookCell[];
  metadata: Record<string, unknown>;
  nbformat: number;
  nbformat_minor: number;
  [key: string]: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeSource(value: unknown): string {
  if (Array.isArray(value)) {
    return value.filter((line): line is string => typeof line === "string").join("");
  }
  return typeof value === "string" ? value : "";
}

function splitSourceLines(source: string): string[] {
  if (!source) return [];
  return source.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

export function createEmptyNotebook(): NotebookDocument {
  return {
    cells: [],
    metadata: {
      kernelspec: {
        display_name: "Python 3",
        language: "python",
        name: "python3",
      },
      language_info: {
        name: "python",
      },
    },
    nbformat: 4,
    nbformat_minor: 5,
  };
}

export function serializeNotebookDocument(document: NotebookDocument): string {
  const payload = {
    ...document,
    cells: document.cells.map((cell) => ({
      ...cell,
      cell_type: cell.cell_type,
      metadata: isRecord(cell.metadata) ? cell.metadata : {},
      source: splitSourceLines(cell.source),
    })),
    metadata: isRecord(document.metadata) ? document.metadata : {},
    nbformat: typeof document.nbformat === "number" ? document.nbformat : 4,
    nbformat_minor:
      typeof document.nbformat_minor === "number" ? document.nbformat_minor : 5,
  };

  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function createEmptyNotebookContent(): string {
  return serializeNotebookDocument(createEmptyNotebook());
}

export function parseNotebookContent(content: string): NotebookDocument | null {
  if (!content.trim()) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }

  if (!isRecord(parsed) || !Array.isArray(parsed.cells)) {
    return null;
  }

  const cells: NotebookCell[] = parsed.cells
    .filter(isRecord)
    .map((rawCell) => {
      const cellType: NotebookCellType =
        rawCell.cell_type === "markdown" || rawCell.cell_type === "raw"
          ? rawCell.cell_type
          : "code";

      const cell: NotebookCell = {
        ...rawCell,
        cell_type: cellType,
        metadata: isRecord(rawCell.metadata) ? rawCell.metadata : {},
        source: normalizeSource(rawCell.source),
      };

      if (cellType === "code") {
        cell.execution_count =
          typeof rawCell.execution_count === "number"
            ? rawCell.execution_count
            : null;
        cell.outputs = Array.isArray(rawCell.outputs) ? rawCell.outputs : [];
      }

      return cell;
    });

  return {
    ...parsed,
    cells,
    metadata: isRecord(parsed.metadata) ? parsed.metadata : {},
    nbformat: typeof parsed.nbformat === "number" ? parsed.nbformat : 4,
    nbformat_minor:
      typeof parsed.nbformat_minor === "number" ? parsed.nbformat_minor : 5,
  };
}

export function createNotebookCell(type: "code" | "markdown"): NotebookCell {
  const id = `cell-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;

  if (type === "markdown") {
    return {
      id,
      cell_type: "markdown",
      metadata: {},
      source: "",
    };
  }

  return {
    id,
    cell_type: "code",
    metadata: {},
    source: "",
    execution_count: null,
    outputs: [],
  };
}

export function addNotebookCell(
  document: NotebookDocument,
  type: "code" | "markdown",
  insertAt?: number
): NotebookDocument {
  const cells = [...document.cells];
  const index =
    typeof insertAt === "number"
      ? Math.max(0, Math.min(insertAt, cells.length))
      : cells.length;
  cells.splice(index, 0, createNotebookCell(type));
  return {
    ...document,
    cells,
  };
}

export function updateNotebookCellSource(
  document: NotebookDocument,
  cellIndex: number,
  source: string
): NotebookDocument {
  return {
    ...document,
    cells: document.cells.map((cell, index) => {
      if (index !== cellIndex) return cell;
      return { ...cell, source };
    }),
  };
}

export interface NotebookCellExecutionUpdate {
  stdout?: string | null;
  stderr?: string | null;
  compileOutput?: string | null;
  message?: string | null;
  status?: { id?: number; description?: string } | null;
  executionCount?: number | null;
  outputs?: unknown[] | null;
  elapsedSeconds?: number | null;
}

const MATPLOTLIB_FONT_CACHE_NOTICE =
  /^[ \t]*Matplotlib is building the font cache; this may take a moment\.?[ \t]*(?:\r?\n|$)/gim;

export function stripIdeOutputNoise(value: string): string {
  return value.replace(MATPLOTLIB_FONT_CACHE_NOTICE, "");
}

function sanitizeNotebookOutput(
  output: Record<string, unknown>
): Record<string, unknown> | null {
  if (output.output_type !== "stream" || output.name !== "stderr") {
    return output;
  }

  const rawText = output.text;
  const text =
    typeof rawText === "string"
      ? rawText
      : Array.isArray(rawText)
        ? rawText.filter((part): part is string => typeof part === "string").join("")
        : "";
  if (!text) return output;

  const cleaned = stripIdeOutputNoise(text);
  if (cleaned === text) return output;
  if (!cleaned.trim()) return null;
  return { ...output, text: cleaned };
}

function createNotebookOutputsFromRun(
  update: NotebookCellExecutionUpdate
): unknown[] {
  if (Array.isArray(update.outputs)) {
    const sanitized: unknown[] = [];
    for (const output of update.outputs) {
      if (!output || typeof output !== "object" || Array.isArray(output)) {
        continue;
      }
      const next = sanitizeNotebookOutput(output as Record<string, unknown>);
      if (next) sanitized.push(next);
    }
    return sanitized;
  }

  const outputs: unknown[] = [];
  const statusId = update.status?.id;
  const failed = typeof statusId === "number" && statusId !== 3;

  if (update.compileOutput?.trim()) {
    outputs.push({
      output_type: "error",
      ename: "CompilationError",
      evalue: update.compileOutput,
      traceback: [update.compileOutput],
    });
  }

  const stderrText = update.stderr
    ? stripIdeOutputNoise(update.stderr)
    : "";
  if (stderrText.trim()) {
    outputs.push({
      output_type: "stream",
      name: "stderr",
      text: stderrText,
    });
  }

  if (update.stdout) {
    outputs.push({
      output_type: "stream",
      name: "stdout",
      text: update.stdout,
    });
  }

  if (update.message?.trim()) {
    outputs.push({
      output_type: "error",
      ename: "RunnerError",
      evalue: update.message,
      traceback: [update.message],
    });
  }

  if (failed && outputs.length === 0) {
    const reason = update.status?.description || "Execution failed";
    outputs.push({
      output_type: "error",
      ename: "ExecutionError",
      evalue: reason,
      traceback: [reason],
    });
  }

  return outputs;
}

export function updateNotebookCellOutput(
  document: NotebookDocument,
  cellIndex: number,
  update: NotebookCellExecutionUpdate
): NotebookDocument {
  return {
    ...document,
    cells: document.cells.map((cell, index) => {
      if (index !== cellIndex || cell.cell_type !== "code") return cell;

      const executionCount =
        typeof update.executionCount === "number"
          ? update.executionCount
          : typeof cell.execution_count === "number"
            ? cell.execution_count
            : null;
      const metadata = { ...(cell.metadata ?? {}) };
      if (
        typeof update.elapsedSeconds === "number" &&
        Number.isFinite(update.elapsedSeconds)
      ) {
        metadata.chameleon_execution_seconds = Number(
          Math.max(0, update.elapsedSeconds).toFixed(3)
        );
      } else {
        delete metadata.chameleon_execution_seconds;
      }

      return {
        ...cell,
        metadata,
        execution_count: executionCount,
        outputs: createNotebookOutputsFromRun(update),
      };
    }),
  };
}

export function clearNotebookCellOutput(
  document: NotebookDocument,
  cellIndex: number
): NotebookDocument {
  return {
    ...document,
    cells: document.cells.map((cell, index) => {
      if (index !== cellIndex || cell.cell_type !== "code") return cell;
      const metadata = { ...(cell.metadata ?? {}) };
      delete metadata.chameleon_execution_seconds;
      return {
        ...cell,
        metadata,
        execution_count: null,
        outputs: [],
      };
    }),
  };
}

export function getNotebookOutputText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value.filter((part): part is string => typeof part === "string").join("");
  }
  return "";
}

export function deleteNotebookCell(
  document: NotebookDocument,
  cellIndex: number
): NotebookDocument {
  return {
    ...document,
    cells: document.cells.filter((_, index) => index !== cellIndex),
  };
}

export function getNotebookCode(
  document: NotebookDocument,
  upToCellIndex?: number
): string {
  return document.cells
    .filter(
      (cell, index) =>
        cell.cell_type === "code" &&
        (typeof upToCellIndex !== "number" || index <= upToCellIndex)
    )
    .map((cell) => cell.source)
    .filter((source) => source.trim().length > 0)
    .join("\n\n");
}
