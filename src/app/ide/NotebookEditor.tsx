"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Braces,
  Check,
  Clock,
  Code2,
  Eraser,
  Eye,
  Loader2,
  NotebookTabs,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Square,
  TextCursorInput,
  Trash2,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  addNotebookCell,
  clearNotebookCellOutput,
  createEmptyNotebookContent,
  deleteNotebookCell,
  getNotebookOutputText,
  parseNotebookContent,
  serializeNotebookDocument,
  stripIdeOutputNoise,
  updateNotebookCellSource,
  type NotebookDocument,
} from "@/lib/ide-notebook";
import { normalizeIdeMarkdownMath } from "@/lib/ide-markdown";
import CodeEditor from "./CodeEditor";
import type { NotebookKernelState } from "./notebook-kernel-client";

interface NotebookEditorProps {
  content: string;
  onChange: (content: string) => void;
  onRunCell: (cellIndex: number) => void;
  isRunning: boolean;
  runningCellIndex: number | null;
  hasFloatingConsole?: boolean;
  kernelState?: NotebookKernelState;
  onRestartKernel?: () => void;
  onStop?: () => void;
}

interface NotebookToolbarProps {
  rawMode: boolean;
  cellCount: number | null;
  isRunning: boolean;
  kernelState?: NotebookKernelState;
  onRestartKernel?: () => void;
  onStop?: () => void;
  onToggleRaw: () => void;
  onAddCodeCell: () => void;
  onAddMarkdownCell: () => void;
}

function getKernelStatusLabel(state: NotebookKernelState): string {
  switch (state.phase) {
    case "loading":
      return "Starting Python...";
    case "installing":
      return "Loading libraries...";
    case "running":
      return "Running...";
    case "ready":
      return "Python ready";
    case "error":
      return "Kernel error";
    default:
      return "Kernel idle";
  }
}

function NotebookToolbar({
  rawMode,
  cellCount,
  isRunning,
  kernelState,
  onRestartKernel,
  onStop,
  onToggleRaw,
  onAddCodeCell,
  onAddMarkdownCell,
}: NotebookToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-background/30 px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Notebook
        </span>
        <span className="rounded-full border border-border/50 bg-background/60 px-2 py-0.5 text-[10px] text-muted-foreground">
          {cellCount === null
            ? "Raw JSON"
            : `${cellCount} ${cellCount === 1 ? "cell" : "cells"}`}
        </span>
        {kernelState ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-background/60 px-2 py-0.5 text-[10px] text-muted-foreground"
            title={kernelState.message || getKernelStatusLabel(kernelState)}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                kernelState.phase === "ready"
                  ? "bg-emerald-500"
                  : kernelState.phase === "error"
                    ? "bg-destructive"
                    : "animate-pulse bg-primary"
              )}
            />
            {getKernelStatusLabel(kernelState)}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {onStop ? (
          <Button
            type="button"
            variant={isRunning ? "destructive" : "ghost"}
            size="sm"
            className="h-8 rounded-full px-2.5 text-[11px]"
            onClick={onStop}
            disabled={!isRunning}
            title="Stop all running cells"
          >
            <Square className="h-3 w-3 fill-current" />
            Stop all
          </Button>
        ) : null}
        {onRestartKernel ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 rounded-full px-2.5 text-[11px]"
            onClick={onRestartKernel}
            disabled={isRunning || kernelState?.phase === "loading" || kernelState?.phase === "installing"}
            title="Restart Python kernel (clears all variables)"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restart kernel
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 rounded-full px-2.5 text-[11px]"
          onClick={onToggleRaw}
        >
          <Braces className="h-3.5 w-3.5" />
          {rawMode ? "Notebook view" : "Raw JSON"}
        </Button>
        {!rawMode && cellCount !== null ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-full px-3 text-[11px]"
              onClick={onAddCodeCell}
            >
              <Plus className="h-3.5 w-3.5" />
              Code cell
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-full px-3 text-[11px]"
              onClick={onAddMarkdownCell}
            >
              <Plus className="h-3.5 w-3.5" />
              Markdown
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}

export const MARKDOWN_LINK_COMPONENT = {
  a: ({ node, ...props }: ComponentProps<"a"> & { node?: unknown }) => {
    void node;
    return <a {...props} target="_blank" rel="noopener noreferrer" />;
  },
};

interface CellInsertBarProps {
  insertAt: number;
  onInsert: (type: "code" | "markdown", insertAt?: number) => void;
}

function CellInsertBar({ insertAt, onInsert }: CellInsertBarProps) {
  return (
    <div className="ide-cell-insert group/insert relative flex h-6 items-center justify-center">
      <div className="ide-cell-insert-line pointer-events-none absolute inset-x-2 top-1/2 h-px -translate-y-1/2 bg-border/0 transition-colors duration-200" />
      <div className="ide-cell-insert-actions relative flex items-center gap-0.5 rounded-full border border-border/70 bg-card/95 p-0.5 shadow-sm backdrop-blur-sm">
        <button
          type="button"
          onClick={() => onInsert("code", insertAt)}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
          title="Insert a code cell here"
          aria-label={`Insert code cell at position ${insertAt + 1}`}
        >
          <Code2 className="h-3 w-3" />
          Code
        </button>
        <span className="h-3 w-px bg-border/70" aria-hidden="true" />
        <button
          type="button"
          onClick={() => onInsert("markdown", insertAt)}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
          title="Insert a markdown cell here"
          aria-label={`Insert markdown cell at position ${insertAt + 1}`}
        >
          <TextCursorInput className="h-3 w-3" />
          MD
        </button>
      </div>
    </div>
  );
}

export interface NotebookOutputBlock {
  id: string;
  kind:
    | "stdout"
    | "stderr"
    | "error"
    | "text"
    | "image"
    | "html"
    | "markdown"
    | "json";
  label: string;
  text: string;
  imageSrc?: string;
  html?: string;
}

function stripAnsi(value: string): string {
  return value.replace(/\u001b\[[0-9;]*m/g, "");
}

const RICH_HTML_TAGS = new Set([
  "a",
  "abbr",
  "b",
  "blockquote",
  "br",
  "caption",
  "code",
  "col",
  "colgroup",
  "dd",
  "del",
  "div",
  "dl",
  "dt",
  "em",
  "figcaption",
  "figure",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "img",
  "ins",
  "kbd",
  "li",
  "mark",
  "ol",
  "p",
  "pre",
  "s",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "u",
  "ul",
]);

const RICH_HTML_DROP_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "link",
  "meta",
  "base",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "option",
  "noscript",
  "template",
  "svg",
  "math",
]);

const RICH_HTML_ATTRS = new Set([
  "class",
  "title",
  "colspan",
  "rowspan",
  "scope",
  "align",
  "valign",
  "href",
  "src",
  "alt",
  "width",
  "height",
  "style",
  "target",
  "rel",
]);

function sanitizeCssValue(value: string): string {
  if (/url\s*\(|expression\s*\(|@import|javascript:/i.test(value)) return "";
  return value;
}

function sanitizeHrefValue(value: string): string | null {
  const trimmed = value.trim();
  if (/^(https?:|mailto:|#)/i.test(trimmed)) return trimmed;
  return null;
}

function sanitizeImageSrcValue(value: string): string | null {
  const trimmed = value.trim();
  if (/^data:image\/(png|jpeg|jpg|gif|webp);/i.test(trimmed)) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function sanitizeRichHtml(html: string): string {
  if (typeof DOMParser === "undefined") {
    return html
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(
    `<div id="chameleon-rich-root">${html}</div>`,
    "text/html"
  );
  const root = doc.getElementById("chameleon-rich-root");
  if (!root) return "";

  const cleanChildren = (parent: ParentNode) => {
    const children = Array.from(parent.childNodes);
    for (const node of children) {
      if (node.nodeType === Node.TEXT_NODE) continue;
      if (node.nodeType !== Node.ELEMENT_NODE) {
        node.remove();
        continue;
      }
      const element = node as HTMLElement;
      const tag = element.tagName.toLowerCase();
      if (RICH_HTML_DROP_TAGS.has(tag)) {
        element.remove();
        continue;
      }
      if (!RICH_HTML_TAGS.has(tag)) {
        cleanChildren(element);
        while (element.firstChild) {
          parent.insertBefore(element.firstChild, element);
        }
        element.remove();
        continue;
      }

      for (const attribute of Array.from(element.attributes)) {
        const name = attribute.name.toLowerCase();
        const value = attribute.value;
        if (!RICH_HTML_ATTRS.has(name) || name.startsWith("on")) {
          element.removeAttribute(attribute.name);
          continue;
        }
        if (name === "href") {
          const safeHref = sanitizeHrefValue(value);
          if (safeHref) element.setAttribute("href", safeHref);
          else element.removeAttribute("href");
        } else if (name === "src") {
          if (tag !== "img") {
            element.removeAttribute("src");
            continue;
          }
          const safeSrc = sanitizeImageSrcValue(value);
          if (safeSrc) element.setAttribute("src", safeSrc);
          else element.removeAttribute("src");
        } else if (name === "style") {
          const safeStyle = sanitizeCssValue(value);
          if (safeStyle) element.setAttribute("style", safeStyle);
          else element.removeAttribute("style");
        }
      }

      if (tag === "a") element.setAttribute("rel", "noopener noreferrer");
      if (tag === "img") element.setAttribute("loading", "lazy");
      cleanChildren(element);
    }
  };

  cleanChildren(root);
  return root.innerHTML;
}

export function NotebookRichHtml({ html }: { html: string }) {
  const safeHtml = useMemo(() => sanitizeRichHtml(html), [html]);
  if (!safeHtml) return null;
  return (
    <div
      className="ide-markdown ide-rich-html px-3 py-2.5"
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}

export function NotebookRichMarkdown({ text }: { text: string }) {
  return (
    <div className="ide-markdown px-3 py-2.5">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: false }], rehypeHighlight]}
        components={MARKDOWN_LINK_COMPONENT}
      >
        {normalizeIdeMarkdownMath(text)}
      </ReactMarkdown>
    </div>
  );
}

function buildImageDataUri(mime: string, value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:")) return trimmed;
  if (mime === "image/svg+xml") {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(value)}`;
  }
  return `data:${mime};base64,${trimmed.replace(/\s+/g, "")}`;
}

export function renderNotebookOutputs(outputs: unknown[] | undefined): NotebookOutputBlock[] {
  if (!Array.isArray(outputs)) return [];

  const blocks: NotebookOutputBlock[] = [];

  outputs.forEach((output, index) => {
    if (!output || typeof output !== "object" || Array.isArray(output)) return;
    const raw = output as Record<string, unknown>;
    const outputType = typeof raw.output_type === "string" ? raw.output_type : "";

    if (outputType === "stream") {
      const text = getNotebookOutputText(raw.text);
      if (!text) return;
      const cleanedText = stripIdeOutputNoise(stripAnsi(text));
      if (!cleanedText.trim()) return;
      const isStderr = raw.name === "stderr";
      blocks.push({
        id: `stream-${index}`,
        kind: isStderr ? "stderr" : "stdout",
        label: isStderr ? "stderr" : "stdout",
        text: cleanedText,
      });
      return;
    }

    if (outputType === "error") {
      const tracebackText = Array.isArray(raw.traceback)
        ? raw.traceback
            .filter((part): part is string => typeof part === "string")
            .join("")
        : getNotebookOutputText(raw.traceback);
      const ename = typeof raw.ename === "string" ? raw.ename : "Error";
      const evalue = typeof raw.evalue === "string" ? raw.evalue : "";
      const text = tracebackText || [ename, evalue].filter(Boolean).join(": ");
      if (!text) return;
      blocks.push({
        id: `error-${index}`,
        kind: "error",
        label: ename,
        text: stripAnsi(text),
      });
      return;
    }

    if (outputType === "execute_result" || outputType === "display_data") {
      const data =
        raw.data && typeof raw.data === "object" && !Array.isArray(raw.data)
          ? (raw.data as Record<string, unknown>)
          : null;
      if (!data) return;

      const mimeTypes = Object.keys(data);

      for (const [mime, label] of [
        ["image/png", "image"],
        ["image/jpeg", "image"],
        ["image/svg+xml", "image"],
      ] as const) {
        const imageValue = getNotebookOutputText(data[mime]);
        const imageSrc = buildImageDataUri(mime, imageValue);
        if (imageSrc) {
          blocks.push({
            id: `image-${index}`,
            kind: "image",
            label,
            text: "",
            imageSrc,
          });
          return;
        }
      }

      const htmlValue = getNotebookOutputText(data["text/html"]);
      if (htmlValue) {
        blocks.push({
          id: `html-${index}`,
          kind: "html",
          label: "html",
          text: "",
          html: htmlValue,
        });
        return;
      }

      const markdownValue = getNotebookOutputText(data["text/markdown"]);
      if (markdownValue) {
        blocks.push({
          id: `markdown-${index}`,
          kind: "markdown",
          label: "markdown",
          text: markdownValue,
        });
        return;
      }

      if (data["application/json"] !== undefined) {
        let jsonText = "";
        try {
          jsonText =
            typeof data["application/json"] === "string"
              ? (data["application/json"] as string)
              : JSON.stringify(data["application/json"], null, 2);
        } catch {
          jsonText = String(data["application/json"]);
        }
        if (jsonText) {
          blocks.push({
            id: `json-${index}`,
            kind: "json",
            label: "json",
            text: jsonText,
          });
          return;
        }
      }

      const plainText = getNotebookOutputText(data["text/plain"]);
      if (plainText) {
        blocks.push({
          id: `result-${index}`,
          kind: "text",
          label: "output",
          text: stripAnsi(plainText),
        });
        return;
      }

      if (mimeTypes.length > 0) {
        blocks.push({
          id: `rich-${index}`,
          kind: "text",
          label: mimeTypes[0],
          text: `Rich output (${mimeTypes.join(", ")}) is stored in this notebook.`,
        });
      }
      return;
    }

    const fallbackText = getNotebookOutputText(raw.text);
    if (fallbackText) {
      blocks.push({
        id: `output-${index}`,
        kind: "stdout",
        label: outputType || "output",
        text: stripAnsi(fallbackText),
      });
    }
  });

  return blocks;
}

function formatElapsedSeconds(seconds: number): string {
  return `${Math.max(0, seconds).toFixed(2)}s`;
}

function CellTimer({
  running,
  storedSeconds,
}: {
  running: boolean;
  storedSeconds: number | null;
}) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!running) {
      setElapsed(0);
      return;
    }
    const startedAt = performance.now();
    setElapsed(0);
    const timer = window.setInterval(() => {
      setElapsed((performance.now() - startedAt) / 1000);
    }, 100);
    return () => window.clearInterval(timer);
  }, [running]);

  if (!running && (storedSeconds === null || !Number.isFinite(storedSeconds))) {
    return null;
  }

  const seconds = running ? elapsed : (storedSeconds ?? 0);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-mono text-[10px] tabular-nums",
        running ? "text-primary" : "text-muted-foreground/80"
      )}
      title={running ? "Elapsed cell time" : "Last cell execution time"}
    >
      <Clock className="h-3 w-3" />
      {formatElapsedSeconds(seconds)}
    </span>
  );
}

export default function NotebookEditor({
  content,
  onChange,
  onRunCell,
  isRunning,
  runningCellIndex,
  hasFloatingConsole = false,
  kernelState,
  onRestartKernel,
  onStop,
}: NotebookEditorProps) {
  const [rawMode, setRawMode] = useState(false);
  const [editingMarkdownIndex, setEditingMarkdownIndex] = useState<number | null>(null);
  const [activeCellIndex, setActiveCellIndex] = useState<number | null>(null);
  const [focusCellIndex, setFocusCellIndex] = useState<number | null>(null);
  const cellsScrollRef = useRef<HTMLDivElement>(null);
  const notebook = useMemo(() => parseNotebookContent(content), [content]);

  useEffect(() => {
    if (focusCellIndex === null) return;
    const frame = window.requestAnimationFrame(() => {
      const cellElement = cellsScrollRef.current?.querySelector<HTMLElement>(
        `[data-ide-cell-index="${focusCellIndex}"]`
      );
      cellElement?.scrollIntoView({
        block: "nearest",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
      setFocusCellIndex(null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusCellIndex]);

  function commit(next: NotebookDocument) {
    onChange(serializeNotebookDocument(next));
  }

  function updateCell(index: number, source: string) {
    if (!notebook) return;
    commit(updateNotebookCellSource(notebook, index, source));
  }

  function addCell(type: "code" | "markdown", insertAt?: number) {
    const base =
      notebook ?? parseNotebookContent(createEmptyNotebookContent());
    if (!base) return;
    const fallbackIndex =
      activeCellIndex !== null && activeCellIndex < base.cells.length
        ? activeCellIndex + 1
        : base.cells.length;
    const requestedIndex =
      typeof insertAt === "number" ? insertAt : fallbackIndex;
    const index = Math.max(0, Math.min(requestedIndex, base.cells.length));
    commit(addNotebookCell(base, type, index));
    setRawMode(false);
    setActiveCellIndex(index);
    setFocusCellIndex(index);
    setEditingMarkdownIndex(type === "markdown" ? index : null);
  }

  function removeCell(index: number) {
    if (!notebook) return;
    commit(deleteNotebookCell(notebook, index));
    setEditingMarkdownIndex((current) =>
      current === null
        ? null
        : current === index
          ? null
          : current > index
            ? current - 1
            : current
    );
    setActiveCellIndex((current) =>
      current === null
        ? null
        : current === index
          ? null
          : current > index
            ? current - 1
            : current
    );
  }

  function clearCellOutput(index: number) {
    if (!notebook) return;
    commit(clearNotebookCellOutput(notebook, index));
  }

  function moveCell(index: number, direction: -1 | 1) {
    if (!notebook) return;
    const target = index + direction;
    if (target < 0 || target >= notebook.cells.length) return;
    const cells = [...notebook.cells];
    const [moved] = cells.splice(index, 1);
    cells.splice(target, 0, moved);
    commit({ ...notebook, cells });
    const swapIndex = (current: number | null) => {
      if (current === null) return null;
      if (current === index) return target;
      if (current === target) return index;
      return current;
    };
    setEditingMarkdownIndex(swapIndex);
    setActiveCellIndex(swapIndex);
  }

  function resetNotebook() {
    onChange(createEmptyNotebookContent());
    setRawMode(false);
    setEditingMarkdownIndex(null);
    setActiveCellIndex(null);
    setFocusCellIndex(null);
  }

  if (rawMode) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <NotebookToolbar
          rawMode
          cellCount={notebook ? notebook.cells.length : null}
          isRunning={isRunning}
          kernelState={kernelState}
          onRestartKernel={onRestartKernel}
          onStop={onStop}
          onToggleRaw={() => setRawMode(false)}
          onAddCodeCell={() => addCell("code")}
          onAddMarkdownCell={() => addCell("markdown")}
        />
        <div className="ide-code-surface min-h-0 flex-1">
          <CodeEditor
            language={null}
            filename="notebook.ipynb"
            value={content}
            onChange={onChange}
            placeholder='{"cells": []}'
            className={hasFloatingConsole ? "ide-code-console-open" : undefined}
          />
        </div>
      </div>
    );
  }

  if (!notebook) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <NotebookToolbar
          rawMode={false}
          cellCount={null}
          isRunning={isRunning}
          kernelState={kernelState}
          onRestartKernel={onRestartKernel}
          onStop={onStop}
          onToggleRaw={() => setRawMode(true)}
          onAddCodeCell={() => addCell("code")}
          onAddMarkdownCell={() => addCell("markdown")}
        />
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-5">
          <div className="w-full max-w-md rounded-3xl border border-border/60 bg-background/40 p-6 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-destructive/25 bg-destructive/10 text-destructive">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-foreground">
              Invalid notebook JSON
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              This <span className="font-mono">.ipynb</span> file is not valid notebook JSON.
              You can reset it to a clean empty notebook or repair the raw JSON.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button type="button" size="sm" onClick={resetNotebook}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset notebook
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRawMode(true)}
              >
                <Braces className="h-3.5 w-3.5" />
                Edit raw JSON
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <NotebookToolbar
        rawMode={false}
        cellCount={notebook.cells.length}
        isRunning={isRunning}
        kernelState={kernelState}
        onRestartKernel={onRestartKernel}
        onStop={onStop}
        onToggleRaw={() => setRawMode(true)}
        onAddCodeCell={() => addCell("code")}
        onAddMarkdownCell={() => addCell("markdown")}
      />
      {notebook.cells.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-5">
          <div className="w-full max-w-md rounded-3xl border border-dashed border-border/70 bg-background/30 p-6 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
              <NotebookTabs className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-foreground">
              This notebook is empty
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Add blank code or markdown cells. Every cell starts empty so you can build
              the notebook yourself.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button type="button" size="sm" onClick={() => addCell("code")}>
                <Code2 className="h-3.5 w-3.5" />
                Add code cell
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addCell("markdown")}
              >
                <TextCursorInput className="h-3.5 w-3.5" />
                Add markdown cell
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div
          ref={cellsScrollRef}
          className={cn(
            "ide-scrollbar overscroll-contain min-h-0 flex-1 overflow-auto p-3 md:p-4",
            hasFloatingConsole && "ide-notebook-console-space"
          )}
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col">
            <CellInsertBar insertAt={0} onInsert={addCell} />
            {notebook.cells.map((cell, index) => {
              const isCode = cell.cell_type === "code";
              const isMarkdown = cell.cell_type === "markdown";
              const isEditingMarkdown = isMarkdown && editingMarkdownIndex === index;
              const isActive = activeCellIndex === index;
              const outputs = isCode && Array.isArray(cell.outputs) ? cell.outputs : [];
              const renderedOutputs = renderNotebookOutputs(outputs);
              const hasExecution = typeof cell.execution_count === "number";
              const storedElapsedRaw = cell.metadata?.chameleon_execution_seconds;
              const storedElapsedSeconds =
                typeof storedElapsedRaw === "number" &&
                Number.isFinite(storedElapsedRaw)
                  ? storedElapsedRaw
                  : null;
              const cellIsRunning =
                isCode && (runningCellIndex === index || runningCellIndex === -1);
              const cellLabel = isCode
                ? "Code"
                : cell.cell_type === "markdown"
                  ? "Markdown"
                  : "Raw";
              const CellIcon = isCode ? Code2 : TextCursorInput;

              return (
                <Fragment
                  key={
                    typeof cell.id === "string" && cell.id
                      ? cell.id
                      : `${index}-${cell.cell_type}`
                  }
                >
                <div
                  data-ide-cell-index={index}
                  onPointerDownCapture={() => setActiveCellIndex(index)}
                  onFocusCapture={() => setActiveCellIndex(index)}
                  className={cn(
                    "overflow-hidden rounded-2xl border bg-card/70 shadow-sm transition-colors",
                    isActive ? "border-primary/45" : "border-border/60"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-muted/20 px-3 py-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                          isCode
                            ? "border-primary/25 bg-primary/10 text-primary"
                            : "border-border/60 bg-muted/60 text-muted-foreground"
                        )}
                      >
                        <CellIcon className="h-3 w-3" />
                        {cellLabel} {index + 1}
                      </span>
                      {isCode ? (
                        <>
                          <span className="font-mono text-[10px] text-muted-foreground/80">
                            Python
                          </span>
                          {hasExecution ? (
                            <span className="font-mono text-[10px] text-muted-foreground/70">
                              [{cell.execution_count}]
                            </span>
                          ) : null}
                          {cellIsRunning || storedElapsedSeconds !== null ? (
                            <CellTimer
                              running={cellIsRunning}
                              storedSeconds={storedElapsedSeconds}
                            />
                          ) : null}
                        </>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {isCode ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className={cn(
                            "h-7 w-7 rounded-full",
                            cellIsRunning &&
                              "text-destructive hover:bg-destructive/10 hover:text-destructive"
                          )}
                          onClick={() => {
                            if (cellIsRunning) {
                              onStop?.();
                            } else {
                              onRunCell(index);
                            }
                          }}
                          disabled={
                            cellIsRunning
                              ? !onStop
                              : isRunning || !cell.source.trim()
                          }
                          title={cellIsRunning ? "Stop this cell" : "Run this cell"}
                          aria-label={
                            cellIsRunning
                              ? `Stop cell ${index + 1}`
                              : `Run cell ${index + 1}`
                          }
                        >
                          {cellIsRunning ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      ) : null}
                      {isMarkdown ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 rounded-full px-2 text-[10px] text-muted-foreground hover:text-foreground"
                          onClick={() =>
                            setEditingMarkdownIndex(isEditingMarkdown ? null : index)
                          }
                          title={
                            isEditingMarkdown
                              ? "Render markdown"
                              : "Edit markdown source"
                          }
                          aria-label={
                            isEditingMarkdown
                              ? `Preview markdown cell ${index + 1}`
                              : `Edit markdown cell ${index + 1}`
                          }
                        >
                          {isEditingMarkdown ? (
                            <Eye className="h-3 w-3" />
                          ) : (
                            <Pencil className="h-3 w-3" />
                          )}
                          {isEditingMarkdown ? "Preview" : "Edit"}
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-full"
                        onClick={() => moveCell(index, -1)}
                        disabled={index === 0}
                        title="Move cell up"
                        aria-label={`Move cell ${index + 1} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-full"
                        onClick={() => moveCell(index, 1)}
                        disabled={index === notebook.cells.length - 1}
                        title="Move cell down"
                        aria-label={`Move cell ${index + 1} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => removeCell(index)}
                        title="Delete cell"
                        aria-label={`Delete cell ${index + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  {isCode ? (
                    <div className="ide-notebook-editor overflow-hidden">
                      <CodeEditor
                        language="python"
                        filename="cell.py"
                        value={cell.source}
                        onChange={(value) => updateCell(index, value)}
                        height="auto"
                        minHeight="88px"
                        placeholder="Write Python in this cell…"
                        autoFocus={focusCellIndex === index}
                      />
                    </div>
                  ) : isMarkdown ? (
                    isEditingMarkdown ? (
                      <textarea
                        autoFocus
                        ref={(element) => {
                          if (!element) return;
                          element.style.height = "auto";
                          element.style.height = `${element.scrollHeight}px`;
                        }}
                        value={cell.source}
                        onChange={(event) => {
                          event.target.style.height = "auto";
                          event.target.style.height = `${event.target.scrollHeight}px`;
                          updateCell(index, event.target.value);
                        }}
                        onKeyDown={(event) => {
                          if (
                            (event.metaKey || event.ctrlKey) &&
                            event.key === "Enter"
                          ) {
                            event.preventDefault();
                            setEditingMarkdownIndex(null);
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            setEditingMarkdownIndex(null);
                          }
                        }}
                        placeholder="Write markdown in this cell… (# Heading, **bold**, lists, tables, code blocks, LaTeX)"
                        spellCheck={false}
                        rows={3}
                        className="ide-notebook-textarea block min-h-[88px] w-full resize-none overflow-hidden bg-transparent px-3 py-3 font-mono text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/70"
                      />
                    ) : cell.source.trim() ? (
                      <div
                        className="ide-markdown cursor-text px-4 py-4"
                        onDoubleClick={() => setEditingMarkdownIndex(index)}
                        title="Double-click to edit markdown"
                      >
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm, remarkMath]}
                          rehypePlugins={[
                            [rehypeKatex, { strict: false }],
                            rehypeHighlight,
                          ]}
                          components={MARKDOWN_LINK_COMPONENT}
                        >
                          {normalizeIdeMarkdownMath(cell.source)}
                        </ReactMarkdown>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingMarkdownIndex(index)}
                        className="flex w-full flex-col items-start gap-1 px-4 py-4 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/20 hover:text-foreground"
                      >
                        <span className="font-medium">Empty markdown cell</span>
                        <span className="text-[11px] text-muted-foreground/80">
                          Click here to write markdown, then double-click the rendered
                          text to edit it again.
                        </span>
                      </button>
                    )
                  ) : (
                    <textarea
                      value={cell.source}
                      onChange={(event) => updateCell(index, event.target.value)}
                      placeholder="Write raw text in this cell…"
                      spellCheck={false}
                      rows={Math.max(3, cell.source.split("\n").length)}
                      className="ide-notebook-textarea block w-full resize-y bg-transparent px-3 py-3 font-mono text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/70"
                    />
                  )}
                  {isCode ? (
                    <div className="border-t border-border/50 bg-muted/15">
                      <div className="flex items-center justify-between gap-2 px-3 py-1.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              hasExecution
                                ? renderedOutputs.some(
                                    (output) =>
                                      output.kind === "error" ||
                                      output.kind === "stderr"
                                  )
                                  ? "bg-destructive"
                                  : "bg-primary"
                                : "bg-muted-foreground/35"
                            )}
                          />
                          Output
                          {hasExecution ? (
                            <span className="font-mono text-[10px] tracking-normal text-muted-foreground/75">
                              [{cell.execution_count}]
                            </span>
                          ) : null}
                        </div>
                        {renderedOutputs.length > 0 && !cellIsRunning ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 rounded-full px-2 text-[10px] text-muted-foreground hover:text-foreground"
                            onClick={() => clearCellOutput(index)}
                            title="Clear cell output"
                          >
                            <Eraser className="h-3 w-3" />
                            Clear
                          </Button>
                        ) : null}
                      </div>
                      {cellIsRunning ? (
                        <div className="space-y-2 px-3 pb-3">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="flex items-center gap-2">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                              Running cell {index + 1}…
                            </span>
                            {onStop ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-6 rounded-full border-destructive/30 px-2.5 text-[10px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={onStop}
                                title="Stop this cell"
                              >
                                <Square className="h-2.5 w-2.5 fill-current" />
                                Stop cell
                              </Button>
                            ) : null}
                          </div>
                          <div className="ide-cell-progress" aria-hidden="true" />
                        </div>
                      ) : renderedOutputs.length > 0 ? (
                        <div
                          key={`${cell.execution_count ?? "stored"}-${
                            renderedOutputs.length
                          }-${renderedOutputs[0]?.text.length ?? 0}`}
                          className="ide-cell-output space-y-2 px-3 pb-3"
                        >
                          {renderedOutputs.map((output) => {
                            const isError =
                              output.kind === "error" || output.kind === "stderr";
                            return (
                              <div
                                key={output.id}
                                className={cn(
                                  "overflow-hidden rounded-xl border",
                                  isError
                                    ? "border-destructive/25 bg-destructive/5"
                                    : "border-border/50 bg-background/55"
                                )}
                              >
                                <div
                                  className={cn(
                                    "flex items-center gap-1.5 border-b px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.12em]",
                                    isError
                                      ? "border-destructive/20 text-destructive"
                                      : "border-border/50 text-muted-foreground"
                                  )}
                                >
                                  {isError ? (
                                    <AlertTriangle className="h-3 w-3" />
                                  ) : (
                                    <Check className="h-3 w-3 text-primary" />
                                  )}
                                  {output.label}
                                </div>
                                {output.kind === "html" ? (
                                  <NotebookRichHtml html={output.html ?? ""} />
                                ) : output.kind === "image" && output.imageSrc ? (
                                  <div className="ide-rich-image-wrap">
                                    <img
                                      src={output.imageSrc}
                                      alt="Notebook cell output"
                                      loading="lazy"
                                    />
                                  </div>
                                ) : output.kind === "markdown" ? (
                                  <NotebookRichMarkdown text={output.text} />
                                ) : (
                                  <pre
                                    className={cn(
                                      "ide-scrollbar max-h-[320px] overflow-auto whitespace-pre-wrap break-words px-3 py-2.5 font-mono text-xs leading-relaxed",
                                      isError ? "text-destructive" : "text-foreground"
                                    )}
                                  >
                                    {output.text}
                                  </pre>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : hasExecution ? (
                        <p className="px-3 pb-2.5 text-[11px] text-muted-foreground/80">
                          Executed with no output.
                        </p>
                      ) : cell.source.trim() ? (
                        <p className="px-3 pb-2.5 text-[11px] text-muted-foreground/65">
                          Run this cell to see its output here.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <CellInsertBar insertAt={index + 1} onInsert={addCell} />
                </Fragment>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
