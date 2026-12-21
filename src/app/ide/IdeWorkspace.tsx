"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudUpload,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  FilePlus2,
  Globe,
  Link2,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Play,
  Plus,
  Share2,
  Square,
  Terminal,
  Trash2,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  MAX_IDE_FILES,
  MAX_IDE_FILE_LABEL,
  MAX_IMPORT_FILE_BYTES,
  cleanIdeFileName,
  createIdeFile,
  createImportedIdeFile,
  getAvailableIdeFileName,
  getIdeFileNameError,
  type IdeFile,
} from "@/lib/ide-files";
import { normalizeIdeCloudFiles } from "@/lib/ide-cloud";
import { getIdeErrorMessage } from "@/lib/ide-errors";
import { splitInteractiveOutput } from "@/lib/ide-interactive";
import { readIdeNavCollapsed, writeIdeNavCollapsed } from "@/lib/ide-nav-state";
import {
  detectIdeFileType,
  type IdeFileTypeInfo,
} from "@/lib/ide-languages";
import {
  createEmptyNotebookContent,
  parseNotebookContent,
  serializeNotebookDocument,
  updateNotebookCellOutput,
} from "@/lib/ide-notebook";
import CodeEditor from "./CodeEditor";
import IdeFileIcon from "./IdeFileIcon";
import { IdeSettingsMenu, IdeTabSizeStatus } from "./IdeSettingsMenu";
import NotebookEditor, { NotebookRichMarkdown } from "./NotebookEditor";
import MarlinePanel from "./MarlinePanel";
import {
  applyMarlineEdits,
  type MarlineEditAction,
  type MarlineActionResult,
} from "@/lib/ide-marline";
import {
  getNotebookKernel,
  isNotebookKernelStoppedError,
  NotebookKernelStoppedError,
  type NotebookKernelState,
} from "./notebook-kernel-client";

const SIDEBAR_STORAGE_KEY = "chameleon_ide_sidebar_collapsed";
const CONSOLE_STORAGE_KEY = "chameleon_ide_console_open";
const CONSOLE_HEIGHT_STORAGE_KEY = "chameleon_ide_console_height";
const CONSOLE_DEFAULT_HEIGHT = 240;
const CONSOLE_MIN_HEIGHT = 140;
const CONSOLE_MAX_HEIGHT = 560;
const MARLINE_OPEN_STORAGE_KEY = "chameleon_ide_marline_open";
const MARLINE_WIDTH_STORAGE_KEY = "chameleon_ide_marline_width";
const MARLINE_DEFAULT_WIDTH = 392;
const MARLINE_MIN_WIDTH = 320;
const MARLINE_MAX_WIDTH = 640;
const EXTENSION_HINTS = [".py", ".java", ".ipynb", ".js", ".cpp", ".r", ".md", ".txt"];

function clampMarlineWidth(width: number): number {
  return Math.min(MARLINE_MAX_WIDTH, Math.max(MARLINE_MIN_WIDTH, Math.round(width)));
}

function clampConsoleHeight(height: number): number {
  return Math.min(CONSOLE_MAX_HEIGHT, Math.max(CONSOLE_MIN_HEIGHT, Math.round(height)));
}

type SaveState = "idle" | "saving" | "saved" | "error";
type MarkdownViewMode = "preview" | "edit";
type FileDialogMode = "create" | "rename";

type TerminalEntryKind = "command" | "stdout" | "stderr" | "meta" | "input" | "system";

interface TerminalEntry {
  id: number;
  kind: TerminalEntryKind;
  text: string;
}

interface TerminalSession {
  entries: TerminalEntry[];
  renderedStdout: string;
  stdinLines: string[];
  awaitingInput: boolean;
}

const EMPTY_TERMINAL_SESSION: TerminalSession = {
  entries: [],
  renderedStdout: "",
  stdinLines: [],
  awaitingInput: false,
};

function buildTerminalCommand(runtime: string | null, filename: string): string | undefined {
  if (!runtime) return undefined;
  const base = filename.replace(/\.[^.]+$/, "");
  switch (runtime) {
    case "python":
      return `python ${filename}`;
    case "javascript":
      return `node ${filename}`;
    case "java":
      return `java ${base}`;
    case "r":
      return `Rscript ${filename}`;
    case "cpp":
      return `g++ ${filename} && ./a.out`;
    default:
      return filename;
  }
}

interface RunResult {
  stdout: string | null;
  stderr: string | null;
  compileOutput: string | null;
  message: string | null;
  status: { id?: number; description?: string } | null;
  time: string | null;
  memory: number | null;
  token: string | null;
  roundTripMs: number;
  ranAt: string;
  label: string;
  summary?: string | null;
}

type RunState =
  | { status: "idle" }
  | { status: "running"; label: string }
  | { status: "stopped"; message?: string }
  | { status: "error"; message: string }
  | { status: "result"; result: RunResult };

interface RunResponse {
  stdout?: string | null;
  stderr?: string | null;
  compileOutput?: string | null;
  message?: string | null;
  status?: { id?: number; description?: string } | null;
  time?: string | null;
  memory?: number | null;
  token?: string | null;
  error?: string;
}

interface IdeWorkspaceProps {
  userName?: string;
  initialFileId?: string;
  openedFromDrive?: boolean;
}

function formatMemory(kb: number | null): string {
  if (kb === null || Number.isNaN(kb)) return "—";
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${kb} KB`;
}

function OutputBlock({
  title,
  content,
  tone,
}: {
  title: string;
  content: string;
  tone?: "destructive";
}) {
  return (
    <div>
      <p className="mb-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {title}
      </p>
      <pre
        className={cn(
          "ide-scrollbar overflow-x-auto whitespace-pre-wrap break-words rounded-2xl border p-3 leading-relaxed",
          tone === "destructive"
            ? "border-destructive/25 bg-destructive/5 text-destructive"
            : "border-border/50 bg-background/50 text-foreground"
        )}
      >
        {content}
      </pre>
    </div>
  );
}

function RunResultView({ result }: { result: RunResult }) {
  const statusId = result.status?.id;
  const hasFailure = Boolean(
    result.compileOutput ||
      result.stderr ||
      (statusId !== undefined && statusId !== 3)
  );
  const statusLabel =
    result.status?.description ?? (hasFailure ? "Failed" : "Completed");

  return (
    <div className="space-y-3 p-3 font-mono text-xs md:p-4">
      <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-sans text-[10px] font-semibold",
            hasFailure
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-primary/25 bg-primary/10 text-primary"
          )}
        >
          {hasFailure ? (
            <AlertTriangle className="h-3 w-3" />
          ) : (
            <Check className="h-3 w-3" />
          )}
          {statusLabel}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3 w-3" /> {result.time ? `${result.time}s` : "—"}
        </span>
        <span className="inline-flex items-center gap-1">
          <Cpu className="h-3 w-3" /> {formatMemory(result.memory)}
        </span>
        <span>{result.roundTripMs} ms round-trip</span>
        <span className="ml-auto">{result.ranAt}</span>
      </div>
      {result.compileOutput ? (
        <OutputBlock
          title="Compiler output"
          tone="destructive"
          content={result.compileOutput}
        />
      ) : null}
      {result.stderr ? (
        <OutputBlock
          title="Standard error"
          tone="destructive"
          content={result.stderr}
        />
      ) : null}
      {result.stdout ? (
        <OutputBlock title="Standard output" content={result.stdout} />
      ) : null}
      {result.message ? (
        <OutputBlock
          title="Runner message"
          tone="destructive"
          content={result.message}
        />
      ) : null}
      {result.summary ? (
        <p className="rounded-2xl border border-primary/20 bg-primary/5 p-3 font-sans text-xs leading-relaxed text-foreground">
          {result.summary}
        </p>
      ) : null}
      {!result.compileOutput &&
      !result.stderr &&
      !result.stdout &&
      !result.message &&
      !result.summary ? (
        <p className="rounded-2xl border border-border/50 bg-background/40 p-3 font-sans text-xs text-muted-foreground">
          Program finished with no output.
        </p>
      ) : null}
    </div>
  );
}

function TerminalPanel({
  activeFile,
  activeType,
  runState,
  session,
  isRunningOtherFile,
  inputValue,
  onInputChange,
  onSubmitInput,
  onClear,
  onClose,
  onStop,
}: {
  activeFile: IdeFile;
  activeType: IdeFileTypeInfo;
  runState: RunState;
  session: TerminalSession | undefined;
  isRunningOtherFile: boolean;
  inputValue: string;
  onInputChange: (value: string) => void;
  onSubmitInput: () => void;
  onClear: () => void;
  onClose?: () => void;
  onStop?: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isJupyter = activeType.kind === "jupyter";
  const entries = session?.entries ?? EMPTY_TERMINAL_SESSION.entries;
  const awaitingInput = Boolean(session?.awaitingInput);
  const canTypeInput = isJupyter
    ? runState.status !== "running"
    : awaitingInput && runState.status === "running";
  const inputPlaceholder = isJupyter
    ? "Notebook standard input (saved with the file)…"
    : awaitingInput
      ? "Type input and press Enter…"
      : runState.status === "running"
        ? "Program is running…"
        : "Waiting for your program to request input…";

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [entries.length, runState.status, awaitingInput]);

  useEffect(() => {
    if (awaitingInput) inputRef.current?.focus();
  }, [awaitingInput, activeFile.id]);

  return (
    <section className="flex h-full min-h-0 flex-col bg-transparent">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-1.5 md:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="text-xs font-semibold">Terminal</span>
          {runState.status === "running" ? (
            <span className="hidden items-center gap-1 rounded-full border border-border/60 bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline-flex">
              <Loader2 className="h-3 w-3 animate-spin" />
              {awaitingInput ? "Waiting for input" : `Running ${runState.label}`}
            </span>
          ) : isRunningOtherFile ? (
            <span className="hidden items-center gap-1 rounded-full border border-border/60 bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline-flex">
              <Loader2 className="h-3 w-3 animate-spin" />
              Another file is running
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          {(runState.status === "running" || isRunningOtherFile) && onStop ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 rounded-full border-destructive/30 px-2.5 text-[11px] text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={onStop}
              title="Stop execution"
              aria-label="Stop execution"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              Stop
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 rounded-full text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            onClick={onClear}
            title="Clear terminal"
            aria-label="Clear terminal"
            disabled={entries.length === 0}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
          {onClose ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onClick={onClose}
              title="Close terminal"
              aria-label="Close terminal"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      </div>
      <div
        ref={scrollRef}
        className="ide-scrollbar min-h-0 flex-1 overflow-auto px-3 py-2.5 font-mono text-xs leading-relaxed md:px-4 md:py-3"
      >
        {isJupyter ? (
          runState.status === "idle" ? (
            <div className="flex h-full min-h-[110px] flex-col items-center justify-center gap-2 p-4 text-center font-sans">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-border/60 bg-background/50 text-muted-foreground">
                <Terminal className="h-4 w-4" />
              </div>
              <p className="text-xs font-medium text-foreground">Notebook terminal</p>
              <p className="max-w-xs text-[11px] leading-relaxed text-muted-foreground">
                Cell outputs stay attached beneath each cell. Run stats appear here, and
                lines typed below are saved as standard input for the notebook.
              </p>
            </div>
          ) : runState.status === "running" ? (
            <div className="flex h-full min-h-[110px] flex-col items-center justify-center gap-3 p-4 font-sans text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                Running {runState.label}…
              </span>
            </div>
          ) : runState.status === "stopped" ? (
            <div className="flex h-full min-h-[110px] flex-col items-center justify-center gap-2 p-4 text-center font-sans">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-border/60 bg-background/50 text-muted-foreground">
                <Square className="h-3.5 w-3.5 fill-current" />
              </div>
              <p className="text-xs font-medium text-foreground">Execution stopped</p>
              {runState.message ? (
                <p className="max-w-xs text-[11px] leading-relaxed text-muted-foreground">
                  {runState.message}
                </p>
              ) : null}
            </div>
          ) : runState.status === "error" ? (
            <div className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 font-sans text-xs text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Execution failed</p>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                  {runState.message}
                </p>
              </div>
            </div>
          ) : (
            <RunResultView result={runState.result} />
          )
        ) : entries.length === 0 ? (
          <div className="flex h-full min-h-[110px] flex-col items-center justify-center gap-2 p-5 text-center font-sans">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-border/60 bg-background/50 text-muted-foreground">
              <Terminal className="h-4 w-4" />
            </div>
            <p className="text-xs font-medium text-foreground">Terminal ready</p>
            <p className="max-w-xs text-[11px] leading-relaxed text-muted-foreground">
              Run your {activeType.label} file — input and output share one terminal.
              When the program reads input, its prompt appears here followed by a{" "}
              <span className="font-mono text-foreground/80">&gt;</span> line.{" "}
              Press{" "}
              <kbd className="rounded border border-border/60 bg-background/60 px-1 py-0.5 font-mono text-[10px]">
                Ctrl/⌘ + Enter
              </kbd>{" "}
              to run.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {entries.map((entry) => {
              if (entry.kind === "command") {
                return (
                  <div key={entry.id} className="flex gap-2 text-foreground">
                    <span className="select-none text-primary">$</span>
                    <span className="whitespace-pre-wrap break-words">{entry.text}</span>
                  </div>
                );
              }
              if (entry.kind === "input") {
                return (
                  <div key={entry.id} className="flex gap-2 text-foreground">
                    <span className="select-none text-primary">&gt;</span>
                    <span className="whitespace-pre-wrap break-words">{entry.text}</span>
                  </div>
                );
              }
              if (entry.kind === "meta") {
                return (
                  <div key={entry.id} className="pt-1 text-[10px] text-muted-foreground/80">
                    {entry.text}
                  </div>
                );
              }
              if (entry.kind === "system") {
                return (
                  <div key={entry.id} className="italic text-muted-foreground">
                    {entry.text}
                  </div>
                );
              }
              if (entry.kind === "stderr") {
                return (
                  <pre
                    key={entry.id}
                    className="whitespace-pre-wrap break-words text-destructive"
                  >
                    {entry.text}
                  </pre>
                );
              }
              return (
                <pre
                  key={entry.id}
                  className="whitespace-pre-wrap break-words text-foreground"
                >
                  {entry.text}
                </pre>
              );
            })}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 border-t border-border/50 bg-background/40 px-3 py-2 font-mono text-xs md:px-4">
        <span
          className={cn(
            "select-none font-semibold",
            canTypeInput ? "text-primary" : "text-muted-foreground/50"
          )}
        >
          &gt;
        </span>
        <input
          ref={inputRef}
          value={inputValue}
          onChange={(event) => onInputChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onSubmitInput();
            }
          }}
          disabled={!canTypeInput}
          placeholder={inputPlaceholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground/60 disabled:cursor-not-allowed"
        />
        {awaitingInput ? (
          <span className="hidden shrink-0 font-sans text-[10px] text-muted-foreground sm:inline">
            Enter ↵
          </span>
        ) : null}
      </div>
    </section>
  );
}

export default function IdeWorkspace({
  userName,
  initialFileId,
  openedFromDrive = false,
}: IdeWorkspaceProps) {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [files, setFiles] = useState<IdeFile[]>([]);
  const [savedFiles, setSavedFiles] = useState<IdeFile[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [terminalSessions, setTerminalSessions] = useState<
    Record<string, TerminalSession>
  >({});
  const [terminalInput, setTerminalInput] = useState("");
  const terminalSessionsRef = useRef<Record<string, TerminalSession>>({});
  terminalSessionsRef.current = terminalSessions;
  const terminalEntryIdRef = useRef(0);
  const activeTerminalContextRef = useRef<{
    fileId: string;
    type: IdeFileTypeInfo;
    renderedStdout: string;
    stdinLines: string[];
  } | null>(null);
  const [markdownViewMode, setMarkdownViewMode] =
    useState<MarkdownViewMode>("preview");
  const [runStates, setRunStates] = useState<Record<string, RunState>>({});
  const [runningFileId, setRunningFileId] = useState<string | null>(null);
  const [runningCellIndex, setRunningCellIndex] = useState<number | null>(null);
  const activeRunCancelRef = useRef<(() => void) | null>(null);
  const stopRequestedRef = useRef(false);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [dialogMode, setDialogMode] = useState<FileDialogMode | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [renameFileId, setRenameFileId] = useState<string | null>(null);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [deleteFileId, setDeleteFileId] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isNavCollapsed, setIsNavCollapsed] = useState(false);
  const [isConsoleOpen, setIsConsoleOpen] = useState(true);
  const [consoleHeight, setConsoleHeight] = useState(CONSOLE_DEFAULT_HEIGHT);
  const [isMarlineOpen, setIsMarlineOpen] = useState(false);
  const [marlineWidth, setMarlineWidth] = useState(MARLINE_DEFAULT_WIDTH);
  const marlineSnapshotsRef = useRef<
    Map<string, { files: IdeFile[]; activeFileId: string | null }>
  >(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const filesRef = useRef<IdeFile[]>([]);
  const savedFilesRef = useRef<IdeFile[]>([]);
  const activeFileIdRef = useRef<string | null>(null);
  const saveInFlightRef = useRef(false);
  filesRef.current = files;
  savedFilesRef.current = savedFiles;
  activeFileIdRef.current = activeFileId;

  useEffect(() => {
    try {
      setIsSidebarCollapsed(
        window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true"
      );
      setIsNavCollapsed(readIdeNavCollapsed());
      setIsConsoleOpen(
        window.localStorage.getItem(CONSOLE_STORAGE_KEY) !== "false"
      );
      const storedConsoleHeight = Number(
        window.localStorage.getItem(CONSOLE_HEIGHT_STORAGE_KEY)
      );
      if (Number.isFinite(storedConsoleHeight) && storedConsoleHeight > 0) {
        setConsoleHeight(clampConsoleHeight(storedConsoleHeight));
      }
      setIsMarlineOpen(
        window.localStorage.getItem(MARLINE_OPEN_STORAGE_KEY) === "true"
      );
      const storedMarlineWidth = Number(
        window.localStorage.getItem(MARLINE_WIDTH_STORAGE_KEY)
      );
      if (Number.isFinite(storedMarlineWidth) && storedMarlineWidth > 0) {
        setMarlineWidth(clampMarlineWidth(storedMarlineWidth));
      }
    } catch (error) {
      console.error("Failed to restore IDE preferences:", error);
    }

    let cancelled = false;
    let redirecting = false;

    const loadWorkspace = async () => {
      try {
        const response = await fetch("/api/ide/files", { cache: "no-store" });
        if (response.status === 401) {
          redirecting = true;
          router.replace("/auth/signin?next=%2Fide");
          return;
        }

        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            getIdeErrorMessage(
              data && typeof data === "object" && "error" in data
                ? (data as { error?: unknown }).error
                : data,
              "Couldn't load your cloud workspace."
            )
          );
        }
        if (cancelled) return;

        const loaded = normalizeIdeCloudFiles(data?.files);
        setFiles(loaded);
        setSavedFiles(loaded);
        const requestedFile = initialFileId
          ? loaded.find((file) => file.id === initialFileId)
          : undefined;
        setActiveFileId(requestedFile?.id ?? loaded[0]?.id ?? null);
        if (openedFromDrive && requestedFile) {
          toast.success(
            "This is your IDE copy. Edits here don't sync back to Drive."
          );
        }
        if (loaded.length > 0) {
          setSaveState("saved");
          setLastSavedAt(Math.max(...loaded.map((file) => file.updatedAt)));
        }
      } catch (error) {
        if (cancelled) return;
        console.error("Failed to load IDE workspace:", error);
        toast.error(
          getIdeErrorMessage(error, "Couldn't load your cloud workspace.")
        );
      } finally {
        if (!cancelled && !redirecting) setHydrated(true);
      }
    };

    void loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, [initialFileId, openedFromDrive, router]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(CONSOLE_STORAGE_KEY, String(isConsoleOpen));
      window.localStorage.setItem(CONSOLE_HEIGHT_STORAGE_KEY, String(consoleHeight));
    } catch (error) {
      console.error("Failed to save console preference:", error);
    }
  }, [isConsoleOpen, consoleHeight, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(MARLINE_OPEN_STORAGE_KEY, String(isMarlineOpen));
      window.localStorage.setItem(MARLINE_WIDTH_STORAGE_KEY, String(marlineWidth));
    } catch (error) {
      console.error("Failed to save Marline preferences:", error);
    }
  }, [isMarlineOpen, marlineWidth, hydrated]);

  const activeFile = useMemo(
    () => files.find((file) => file.id === activeFileId) ?? null,
    [files, activeFileId]
  );
  const activeType = useMemo(
    () => (activeFile ? detectIdeFileType(activeFile.name) : null),
    [activeFile]
  );
  useEffect(() => {
    setMarkdownViewMode("preview");
  }, [activeFileId]);
  const isDirty = useMemo(() => {
    if (!hydrated) return false;
    const savedById = new Map(savedFiles.map((file) => [file.id, file]));
    if (savedById.size !== files.length) return true;
    for (const file of files) {
      const saved = savedById.get(file.id);
      if (
        !saved ||
        saved.name !== file.name ||
        saved.content !== file.content ||
        saved.stdin !== file.stdin
      ) {
        return true;
      }
    }
    return false;
  }, [files, hydrated, savedFiles]);
  const activeFileDirty = useMemo(() => {
    if (!activeFile) return false;
    const saved = savedFiles.find((file) => file.id === activeFile.id);
    return (
      !saved ||
      saved.name !== activeFile.name ||
      saved.content !== activeFile.content ||
      saved.stdin !== activeFile.stdin
    );
  }, [activeFile, savedFiles]);
  useEffect(() => {
    if (!hydrated || !isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      const message =
        "You have unsaved changes. If you leave now, your latest edits will be lost.";
      event.preventDefault();
      event.returnValue = message;
      return message;
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hydrated, isDirty]);
  const deleteTarget = useMemo(
    () => files.find((file) => file.id === deleteFileId) ?? null,
    [files, deleteFileId]
  );
  const activeRunState: RunState = activeFileId
    ? runStates[activeFileId] ?? { status: "idle" }
    : { status: "idle" };
  const isRunning = runningFileId !== null;
  const [kernelState, setKernelState] = useState<NotebookKernelState>(() =>
    getNotebookKernel().getState()
  );
  useEffect(() => getNotebookKernel().subscribe(setKernelState), []);
  useEffect(() => {
    if (activeType?.kind !== "jupyter") return;
    void getNotebookKernel()
      .warmUp()
      .catch(() => undefined);
  }, [activeType?.kind]);

  const restartNotebookKernel = useCallback(async () => {
    try {
      await getNotebookKernel().restart();
      toast.success("Python kernel restarted. All variables were cleared.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't restart the Python kernel."
      );
    }
  }, []);
  const stopActiveRun = useCallback(() => {
    const cancel = activeRunCancelRef.current;
    if (!cancel) return;
    stopRequestedRef.current = true;
    cancel();
  }, []);
  const beginConsoleResize = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const startY = event.clientY;
      const startHeight = consoleHeight;
      const handleMove = (moveEvent: PointerEvent) => {
        setConsoleHeight(
          clampConsoleHeight(startHeight + (startY - moveEvent.clientY))
        );
      };
      const handleUp = () => {
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", handleUp);
        window.removeEventListener("pointercancel", handleUp);
      };
      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", handleUp);
      window.addEventListener("pointercancel", handleUp);
    },
    [consoleHeight]
  );
  const dialogPreviewName = nameInput.trim() || "untitled";
  const dialogType = nameInput.trim() ? detectIdeFileType(nameInput) : null;
  const nameError =
    attemptedSubmit || nameInput.trim()
      ? getIdeFileNameError(nameInput, files, renameFileId ?? undefined)
      : null;

  const updateActiveContent = useCallback(
    (content: string) => {
      if (!activeFileId) return;
      setFiles((previous) =>
        previous.map((file) =>
          file.id === activeFileId
            ? { ...file, content, updatedAt: Date.now() }
            : file
        )
      );
    },
    [activeFileId]
  );

  const updateActiveStdin = useCallback(
    (stdin: string) => {
      if (!activeFileId) return;
      setFiles((previous) =>
        previous.map((file) =>
          file.id === activeFileId
            ? { ...file, stdin, updatedAt: Date.now() }
            : file
        )
      );
    },
    [activeFileId]
  );

  const updateTerminalSession = useCallback(
    (fileId: string, updater: (session: TerminalSession) => TerminalSession) => {
      setTerminalSessions((previous) => {
        const current = previous[fileId] ?? EMPTY_TERMINAL_SESSION;
        return { ...previous, [fileId]: updater(current) };
      });
    },
    []
  );

  const pushTerminalEntries = useCallback(
    (
      fileId: string,
      incoming: Array<{ kind: TerminalEntryKind; text: string }>
    ) => {
      const prepared = incoming
        .filter((entry) => entry.text.length > 0)
        .map((entry) => ({
          id: ++terminalEntryIdRef.current,
          kind: entry.kind,
          text: entry.text,
        }));
      if (prepared.length === 0) return;
      updateTerminalSession(fileId, (session) => ({
        ...session,
        entries: [...session.entries, ...prepared],
      }));
    },
    [updateTerminalSession]
  );

  const runTerminalAttempt = useCallback(
    async ({
      file,
      type,
      stdinLines,
      fresh,
      previousRaw,
      command,
    }: {
      file: IdeFile;
      type: IdeFileTypeInfo;
      stdinLines: string[];
      fresh: boolean;
      previousRaw: string;
      command?: string;
    }) => {
      if (!type.runtime) return;
      const targetFileId = file.id;
      const label = type.label;
      const attemptStartedAt = performance.now();
      const ranAt = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      const controller = new AbortController();
      stopRequestedRef.current = false;
      activeRunCancelRef.current = () => controller.abort();
      setRunningFileId(targetFileId);
      setRunningCellIndex(null);
      setIsConsoleOpen(true);

      if (fresh) {
        const commandId = ++terminalEntryIdRef.current;
        updateTerminalSession(targetFileId, (session) => ({
          ...session,
          entries: command
            ? [{ id: commandId, kind: "command", text: command }]
            : [],
          renderedStdout: "",
          stdinLines: [],
          awaitingInput: false,
        }));
        setTerminalInput("");
      } else {
        updateTerminalSession(targetFileId, (session) => ({
          ...session,
          awaitingInput: false,
          stdinLines,
        }));
      }
      setRunStates((previous) => ({
        ...previous,
        [targetFileId]: { status: "running", label },
      }));

      let awaitingInput = false;
      try {
        const response = await fetch("/api/ide/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            language: type.runtime,
            code: file.content,
            stdin: stdinLines.length > 0 ? `${stdinLines.join("\n")}\n` : "",
            interactive: true,
          }),
          signal: controller.signal,
        });
        const data = (await response.json().catch(() => null)) as RunResponse | null;
        const roundTripMs = Math.round(performance.now() - attemptStartedAt);

        if (response.status === 401) {
          const message = "Your session expired. Please sign in again to run code.";
          pushTerminalEntries(targetFileId, [{ kind: "stderr", text: message }]);
          setRunStates((previous) => ({
            ...previous,
            [targetFileId]: { status: "error", message },
          }));
          toast.error("Your session expired. Please sign in again.");
          router.push("/auth/signin?next=%2Fide");
          return;
        }

        if (!response.ok || !data) {
          const message =
            data?.error || "The code runner could not complete this request.";
          pushTerminalEntries(targetFileId, [{ kind: "stderr", text: message }]);
          setRunStates((previous) => ({
            ...previous,
            [targetFileId]: { status: "error", message },
          }));
          toast.error(message);
          return;
        }

        const parsedOutput = splitInteractiveOutput(data.stdout);
        awaitingInput = parsedOutput.awaitingInput;
        let deltaStdout = parsedOutput.stdout;
        if (previousRaw && parsedOutput.stdout.startsWith(previousRaw)) {
          deltaStdout = parsedOutput.stdout.slice(previousRaw.length);
        }

        const nextEntries: Array<{ kind: TerminalEntryKind; text: string }> = [];
        if (deltaStdout) nextEntries.push({ kind: "stdout", text: deltaStdout });

        if (awaitingInput) {
          activeTerminalContextRef.current = {
            fileId: targetFileId,
            type,
            renderedStdout: parsedOutput.stdout,
            stdinLines,
          };
          activeRunCancelRef.current = () => {
            stopRequestedRef.current = true;
            const stopEntry = {
              id: ++terminalEntryIdRef.current,
              kind: "system" as const,
              text: "Execution stopped.",
            };
            updateTerminalSession(targetFileId, (session) => ({
              ...session,
              entries: [...session.entries, stopEntry],
              awaitingInput: false,
            }));
            setRunStates((previous) => ({
              ...previous,
              [targetFileId]: { status: "stopped", message: "Execution stopped." },
            }));
            setRunningFileId((current) =>
              current === targetFileId ? null : current
            );
            activeRunCancelRef.current = null;
            activeTerminalContextRef.current = null;
          };
          const prepared = nextEntries.map((entry) => ({
            ...entry,
            id: ++terminalEntryIdRef.current,
          }));
          updateTerminalSession(targetFileId, (session) => ({
            ...session,
            entries: [...session.entries, ...prepared],
            renderedStdout: parsedOutput.stdout,
            stdinLines,
            awaitingInput: true,
          }));
          return;
        }

        const statusId = data.status?.id;
        const hasFailure = Boolean(
          data.compileOutput ||
            data.stderr ||
            (statusId !== undefined && statusId !== 3)
        );
        const statusLabel =
          data.status?.description ?? (hasFailure ? "Failed" : "Completed");
        if (data.compileOutput) {
          nextEntries.push({ kind: "stderr", text: data.compileOutput });
        }
        if (data.stderr) {
          nextEntries.push({ kind: "stderr", text: data.stderr });
        }
        if (data.message) {
          nextEntries.push({ kind: "stderr", text: data.message });
        }
        if (!deltaStdout && nextEntries.length === 0) {
          nextEntries.push({
            kind: "system",
            text: "Program finished with no output.",
          });
        }
        const metaParts = [statusLabel];
        if (data.time) metaParts.push(`${data.time}s`);
        const memoryLabel = formatMemory(data.memory ?? null);
        if (memoryLabel !== "—") metaParts.push(memoryLabel);
        metaParts.push(`${roundTripMs} ms round-trip`);
        metaParts.push(ranAt);
        nextEntries.push({
          kind: "meta",
          text: `— ${metaParts.join(" · ")}`,
        });

        const prepared = nextEntries.map((entry) => ({
          ...entry,
          id: ++terminalEntryIdRef.current,
        }));
        updateTerminalSession(targetFileId, (session) => ({
          ...session,
          entries: [...session.entries, ...prepared],
          renderedStdout: parsedOutput.stdout,
          stdinLines,
          awaitingInput: false,
        }));
        activeTerminalContextRef.current = null;
        setRunStates((previous) => ({
          ...previous,
          [targetFileId]: {
            status: "result",
            result: {
              stdout: parsedOutput.stdout || null,
              stderr: data.stderr ?? null,
              compileOutput: data.compileOutput ?? null,
              message: data.message ?? null,
              status: data.status ?? null,
              time: data.time ?? null,
              memory: data.memory ?? null,
              token: data.token ?? null,
              roundTripMs,
              ranAt,
              label,
            },
          },
        }));
      } catch (error) {
        if (stopRequestedRef.current || controller.signal.aborted) {
          pushTerminalEntries(targetFileId, [
            { kind: "system", text: "Execution stopped." },
          ]);
          setRunStates((previous) => ({
            ...previous,
            [targetFileId]: {
              status: "stopped",
              message: "Execution stopped.",
            },
          }));
          toast.message("Execution stopped.");
          return;
        }
        console.error("IDE run failed:", error);
        const message =
          "Network error while running your code. Check your connection and try again.";
        pushTerminalEntries(targetFileId, [{ kind: "stderr", text: message }]);
        setRunStates((previous) => ({
          ...previous,
          [targetFileId]: { status: "error", message },
        }));
        toast.error(message);
      } finally {
        if (!awaitingInput) {
          activeRunCancelRef.current = null;
          stopRequestedRef.current = false;
          setRunningFileId((current) =>
            current === targetFileId ? null : current
          );
          setRunningCellIndex(null);
          activeTerminalContextRef.current = null;
        }
      }
    },
    [pushTerminalEntries, router, updateTerminalSession]
  );

  const submitTerminalInput = useCallback(() => {
    if (!activeFile || !activeType) return;
    if (activeType.kind === "jupyter") {
      const line = terminalInput;
      const prefix =
        activeFile.stdin.length > 0 && !activeFile.stdin.endsWith("\n")
          ? `${activeFile.stdin}\n`
          : activeFile.stdin;
      updateActiveStdin(`${prefix}${line}\n`);
      setTerminalInput("");
      return;
    }
    const context = activeTerminalContextRef.current;
    if (!context || context.fileId !== activeFile.id) return;
    const session = terminalSessionsRef.current[activeFile.id];
    if (!session?.awaitingInput) return;
    const line = terminalInput.replace(/\r?\n/g, "");
    const inputEntry = {
      id: ++terminalEntryIdRef.current,
      kind: "input" as const,
      text: line,
    };
    const nextStdinLines = [...context.stdinLines, line];
    updateTerminalSession(activeFile.id, (current) => ({
      ...current,
      entries: [...current.entries, inputEntry],
      stdinLines: nextStdinLines,
      awaitingInput: false,
    }));
    setTerminalInput("");
    const latestFile =
      filesRef.current.find((file) => file.id === activeFile.id) ?? activeFile;
    void runTerminalAttempt({
      file: latestFile,
      type: activeType,
      stdinLines: nextStdinLines,
      fresh: false,
      previousRaw: context.renderedStdout,
    });
  }, [
    activeFile,
    activeType,
    runTerminalAttempt,
    terminalInput,
    updateActiveStdin,
    updateTerminalSession,
  ]);

  const runActiveFile = useCallback(
    async (upToCellIndex?: number) => {
      if (!activeFile || !activeType || runningFileId) return;

      if (!activeType.runnable || !activeType.runtime) {
        toast.error(`${activeType.label} files are preview-only and can't be executed.`);
        return;
      }

      if (activeType.kind === "jupyter") {
        const notebook = parseNotebookContent(activeFile.content);
        if (!notebook) {
          toast.error("Notebook JSON is invalid. Fix it or reset the notebook first.");
          return;
        }

        const cellIndexes: number[] = [];
        if (upToCellIndex !== undefined) {
          const targetCell = notebook.cells[upToCellIndex];
          if (
            !targetCell ||
            targetCell.cell_type !== "code" ||
            !targetCell.source.trim()
          ) {
            toast.error("This cell has no code to run.");
            return;
          }
          cellIndexes.push(upToCellIndex);
        } else {
          notebook.cells.forEach((cell, index) => {
            if (cell.cell_type === "code" && cell.source.trim()) {
              cellIndexes.push(index);
            }
          });
          if (cellIndexes.length === 0) {
            toast.error("Add code to at least one cell before running.");
            return;
          }
        }

        const targetFileId = activeFile.id;
        const notebookName = activeFile.name;
        const stdinValue = activeFile.stdin;
        const label =
          upToCellIndex !== undefined ? `Cell ${upToCellIndex + 1}` : "Notebook";
        const kernel = getNotebookKernel();
        const sessionId = `notebook:${targetFileId}`;
        const runStartedAt = performance.now();
        const ranAt = new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        let executionCounter = notebook.cells.reduce(
          (highest, cell) =>
            typeof cell.execution_count === "number"
              ? Math.max(highest, cell.execution_count)
              : highest,
          0
        );
        let finishedCells = 0;
        let failedCells = 0;
        let totalSeconds = 0;
        let activeCellIndexForError: number | null = null;
        let activeCellStartedAt: number | null = null;

        stopRequestedRef.current = false;
        activeRunCancelRef.current = () => {
          kernel.stop();
        };
        setRunningFileId(targetFileId);
        setRunningCellIndex(upToCellIndex ?? cellIndexes[0] ?? null);
        setIsConsoleOpen(true);
        setRunStates((previous) => ({
          ...previous,
          [targetFileId]: { status: "running", label },
        }));

        try {
          for (const cellIndex of cellIndexes) {
            if (stopRequestedRef.current) {
              throw new NotebookKernelStoppedError();
            }
            const cell = notebook.cells[cellIndex];
            if (!cell || cell.cell_type !== "code" || !cell.source.trim()) continue;
            setRunningCellIndex(cellIndex);
            executionCounter += 1;
            const cellExecutionCount = executionCounter;
            activeCellIndexForError = cellIndex;
            const cellStartedAt = performance.now();
            activeCellStartedAt = cellStartedAt;
            const result = await kernel.run({
              sessionId,
              code: cell.source,
              filename: `${notebookName}#cell-${cellIndex + 1}`,
              stdin: stdinValue,
            });
            const cellElapsedSeconds = (performance.now() - cellStartedAt) / 1000;

            finishedCells += 1;
            activeCellIndexForError = null;
            activeCellStartedAt = null;
            const failed =
              typeof result.status?.id === "number" && result.status.id !== 3;
            if (failed) failedCells += 1;
            totalSeconds += Number.parseFloat(result.time) || 0;

            setFiles((previous) =>
              previous.map((file) => {
                if (file.id !== targetFileId) return file;
                const currentNotebook = parseNotebookContent(file.content);
                if (!currentNotebook) return file;
                const targetCell = currentNotebook.cells[cellIndex];
                if (!targetCell || targetCell.cell_type !== "code") return file;
                const nextNotebook = updateNotebookCellOutput(
                  currentNotebook,
                  cellIndex,
                  {
                    outputs: result.outputs,
                    status: result.status,
                    executionCount: cellExecutionCount,
                    elapsedSeconds: cellElapsedSeconds,
                  }
                );
                return {
                  ...file,
                  content: serializeNotebookDocument(nextNotebook),
                  updatedAt: Date.now(),
                };
              })
            );
          }

          if (stopRequestedRef.current) {
            throw new NotebookKernelStoppedError();
          }

          const roundTripMs = Math.round(performance.now() - runStartedAt);
          const baseSummary =
            upToCellIndex !== undefined
              ? `Cell ${upToCellIndex + 1} finished in ${totalSeconds.toFixed(
                  2
                )}s. Its variables stay alive for every other cell in this notebook.`
              : `Ran ${finishedCells} code ${
                  finishedCells === 1 ? "cell" : "cells"
                } in ${totalSeconds.toFixed(
                  2
                )}s. The whole notebook shares one live Python session.`;
          const summary =
            failedCells > 0
              ? `${baseSummary} ${failedCells} ${
                  failedCells === 1 ? "cell reported an error" : "cells reported errors"
                } — check the cell output.`
              : baseSummary;

          setRunStates((previous) => ({
            ...previous,
            [targetFileId]: {
              status: "result",
              result: {
                stdout: null,
                stderr: null,
                compileOutput: null,
                message: null,
                status:
                  failedCells > 0
                    ? { id: 4, description: "Completed with errors" }
                    : { id: 3, description: "Completed" },
                time: totalSeconds.toFixed(2),
                memory: null,
                token: null,
                roundTripMs,
                ranAt,
                label,
                summary,
              },
            },
          }));
        } catch (error) {
          if (stopRequestedRef.current || isNotebookKernelStoppedError(error)) {
            const stoppedMessage =
              finishedCells > 0
                ? `Stopped after ${finishedCells} ${
                    finishedCells === 1 ? "cell" : "cells"
                  }. The Python runtime restarted, so existing variables were cleared.`
                : "Execution stopped. The Python runtime restarted, so existing variables were cleared.";
            setRunStates((previous) => ({
              ...previous,
              [targetFileId]: { status: "stopped", message: stoppedMessage },
            }));
            toast.message("Execution stopped.");
            return;
          }
          console.error("Notebook kernel run failed:", error);
          const message =
            error instanceof Error && error.message
              ? error.message
              : "The Python kernel could not run this cell.";
          if (activeCellIndexForError !== null) {
            const errorCellIndex = activeCellIndexForError;
            const failedElapsedSeconds =
              activeCellStartedAt !== null
                ? (performance.now() - activeCellStartedAt) / 1000
                : null;
            setFiles((previous) =>
              previous.map((file) => {
                if (file.id !== targetFileId) return file;
                const currentNotebook = parseNotebookContent(file.content);
                if (!currentNotebook) return file;
                const nextNotebook = updateNotebookCellOutput(
                  currentNotebook,
                  errorCellIndex,
                  {
                    status: { id: 4, description: "Kernel error" },
                    message,
                    elapsedSeconds: failedElapsedSeconds,
                  }
                );
                return {
                  ...file,
                  content: serializeNotebookDocument(nextNotebook),
                  updatedAt: Date.now(),
                };
              })
            );
          }
          setRunStates((previous) => ({
            ...previous,
            [targetFileId]: { status: "error", message },
          }));
          toast.error(message);
        } finally {
          activeRunCancelRef.current = null;
          stopRequestedRef.current = false;
          setRunningFileId((current) => (current === targetFileId ? null : current));
          setRunningCellIndex(null);
        }
        return;
      }

      if (!activeFile.content.trim()) {
        toast.error("Write some code before running.");
        return;
      }
      await runTerminalAttempt({
        file: activeFile,
        type: activeType,
        stdinLines: [],
        fresh: true,
        previousRaw: "",
        command: buildTerminalCommand(activeType.runtime, activeFile.name),
      });
    },
    [activeFile, activeType, runningFileId, runTerminalAttempt]
  );

  const saveNow = useCallback(async (): Promise<boolean> => {
    if (!hydrated || saveInFlightRef.current) return false;
    if (!isDirty) {
      toast.message("Everything is already saved.");
      return true;
    }

    const submittedFiles = filesRef.current.map((file) => ({
      id: file.id,
      name: file.name,
      content: file.content,
      stdin: file.stdin,
    }));
    const submittedById = new Map(
      submittedFiles.map((file) => [file.id, file])
    );
    const submittedIds = new Set(submittedFiles.map((file) => file.id));
    const deletedIds = savedFilesRef.current
      .filter(
        (saved) => !filesRef.current.some((file) => file.id === saved.id)
      )
      .map((saved) => saved.id);

    saveInFlightRef.current = true;
    setSaveState("saving");

    try {
      const response = await fetch("/api/ide/files", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ files: submittedFiles, deletedIds }),
      });

      if (response.status === 401) {
        router.replace("/auth/signin?next=%2Fide");
        setSaveState("error");
        return false;
      }

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          getIdeErrorMessage(
            data && typeof data === "object" && "error" in data
              ? (data as { error?: unknown }).error
              : data,
            "Couldn't save your workspace. Try again."
          )
        );
      }

      if (
        !data ||
        typeof data !== "object" ||
        !Array.isArray((data as { files?: unknown }).files)
      ) {
        throw new Error(
          "Unexpected response while saving your workspace. Please try again."
        );
      }

      const serverFiles = normalizeIdeCloudFiles(
        (data as { files?: unknown }).files
      );
      const latestFiles = filesRef.current;
      const serverIds = new Set(serverFiles.map((file) => file.id));
      const mergedFiles: IdeFile[] = [];

      for (const serverFile of serverFiles) {
        const latest = latestFiles.find((file) => file.id === serverFile.id);
        if (!latest) continue;
        const submitted = submittedById.get(serverFile.id);
        const changedDuringSave =
          submitted &&
          (latest.name !== submitted.name ||
            latest.content !== submitted.content ||
            latest.stdin !== submitted.stdin);
        if (changedDuringSave) {
          mergedFiles.push({
            ...latest,
            createdAt: serverFile.createdAt,
            updatedAt: serverFile.updatedAt,
            shareEnabled: serverFile.shareEnabled,
            shareToken: serverFile.shareToken,
          });
        } else {
          mergedFiles.push(serverFile);
        }
      }

      for (const latest of latestFiles) {
        if (serverIds.has(latest.id) || submittedIds.has(latest.id)) continue;
        mergedFiles.push(latest);
      }

      const latestActive = activeFileIdRef.current;
      setSavedFiles(serverFiles);
      setFiles(mergedFiles);
      setActiveFileId(
        latestActive && mergedFiles.some((file) => file.id === latestActive)
          ? latestActive
          : mergedFiles[0]?.id ?? null
      );
      setLastSavedAt(
        typeof data?.savedAt === "number" ? data.savedAt : Date.now()
      );
      setSaveState("saved");
      toast.success("All changes saved to the cloud.");
      return true;
    } catch (error) {
      console.error("Failed to save IDE workspace:", error);
      setSaveState("error");
      toast.error(
        getIdeErrorMessage(error, "Couldn't save your workspace. Try again.")
      );
      return false;
    } finally {
      saveInFlightRef.current = false;
    }
  }, [hydrated, isDirty, router]);

  function openShareDialog() {
    if (!activeFile) return;
    setShareError(null);
    setShareOpen(true);
  }

  async function handleToggleShare(enabled: boolean) {
    if (!activeFile || shareBusy || activeFileDirty) return;
    setShareBusy(true);
    setShareError(null);

    try {
      const response = await fetch(`/api/ide/files/${activeFile.id}/share`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ enabled }),
      });

      if (response.status === 401) {
        router.replace("/auth/signin?next=%2Fide");
        return;
      }

      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        throw new Error(
          getIdeErrorMessage(
            data && typeof data === "object" && "error" in data
              ? (data as { error?: unknown }).error
              : data,
            "Couldn't update sharing for this file."
          )
        );
      }

      const nextShareEnabled = Boolean(data.shareEnabled);
      const nextShareToken =
        typeof data.shareToken === "string" ? data.shareToken : null;
      const patchShare = (file: IdeFile) =>
        file.id === activeFile.id
          ? {
              ...file,
              shareEnabled: nextShareEnabled,
              shareToken: nextShareToken,
            }
          : file;

      setFiles((previous) => previous.map(patchShare));
      setSavedFiles((previous) => previous.map(patchShare));
      toast.success(
        nextShareEnabled ? "Read-only link created." : "Share link revoked."
      );
    } catch (error) {
      const message = getIdeErrorMessage(
        error,
        "Couldn't update sharing for this file."
      );
      setShareError(message);
      toast.error(message);
    } finally {
      setShareBusy(false);
    }
  }

  async function handleCopyShareLink() {
    if (!activeFile?.shareToken) return;
    const url = `${window.location.origin}/share/ide/${activeFile.shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Share link copied.");
    } catch {
      toast.error("Clipboard access was blocked by the browser.");
    }
  }

  const runRef = useRef(runActiveFile);
  runRef.current = runActiveFile;
  const saveNowRef = useRef(saveNow);
  saveNowRef.current = saveNow;
  const dialogOpenRef = useRef(false);
  dialogOpenRef.current =
    dialogMode !== null || deleteFileId !== null || shareOpen;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.metaKey && !event.ctrlKey) return;
      const key = event.key.toLowerCase();

      if (key === "s") {
        event.preventDefault();
        void saveNowRef.current();
      } else if (key === "enter") {
        if (dialogOpenRef.current) return;
        event.preventDefault();
        void runRef.current();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    const resetDragState = () => {
      dragDepthRef.current = 0;
      setIsDraggingFiles(false);
    };

    window.addEventListener("drop", resetDragState);
    window.addEventListener("dragend", resetDragState);
    return () => {
      window.removeEventListener("drop", resetDragState);
      window.removeEventListener("dragend", resetDragState);
    };
  }, []);

  function selectFile(fileId: string) {
    setActiveFileId(fileId);
    setCursor({ line: 1, column: 1 });
  }

  function openCreateDialog() {
    setNameInput("");
    setRenameFileId(null);
    setAttemptedSubmit(false);
    setDialogMode("create");
  }

  function openRenameDialog(file: IdeFile) {
    setNameInput(file.name);
    setRenameFileId(file.id);
    setAttemptedSubmit(false);
    setDialogMode("rename");
  }

  function closeFileDialog() {
    setDialogMode(null);
    setRenameFileId(null);
    setAttemptedSubmit(false);
  }

  function openImportPicker() {
    if (files.length >= MAX_IDE_FILES) {
      toast.error(`You can keep up to ${MAX_IDE_FILES} files in the workspace.`);
      return;
    }
    fileInputRef.current?.click();
  }

  async function importLocalFiles(selectedFiles: File[]) {
    if (selectedFiles.length === 0 || isImporting) return;

    const remainingSlots = MAX_IDE_FILES - files.length;
    if (remainingSlots <= 0) {
      toast.error(`You can keep up to ${MAX_IDE_FILES} files in the workspace.`);
      return;
    }

    setIsImporting(true);
    const candidates: Array<{ name: string; content: string }> = [];
    let skippedForSize = 0;
    let skippedBinary = 0;
    let skippedRead = 0;
    let skippedOverflow = 0;

    try {
      for (const selectedFile of selectedFiles) {
        if (candidates.length >= remainingSlots) {
          skippedOverflow += 1;
          continue;
        }

        if (selectedFile.size > MAX_IMPORT_FILE_BYTES) {
          skippedForSize += 1;
          continue;
        }

        try {
          const content = await selectedFile.text();
          if (content.includes("\u0000")) {
            skippedBinary += 1;
            continue;
          }
          candidates.push({ name: selectedFile.name, content });
        } catch (error) {
          console.error("Failed to read imported file:", error);
          skippedRead += 1;
        }
      }

      if (candidates.length === 0) {
        const reasons = [
          skippedForSize > 0 ? `${skippedForSize} larger than ${MAX_IDE_FILE_LABEL}` : "",
          skippedBinary > 0 ? `${skippedBinary} binary` : "",
          skippedRead > 0 ? `${skippedRead} unreadable` : "",
          skippedOverflow > 0
            ? `${skippedOverflow} over the ${MAX_IDE_FILES}-file limit`
            : "",
        ].filter(Boolean);
        toast.error(
          reasons.length > 0
            ? `No files imported: ${reasons.join(", ")}.`
            : "No files selected."
        );
        return;
      }

      const nextFiles = [...files];
      const importedFiles: IdeFile[] = [];

      for (const candidate of candidates) {
        if (nextFiles.length >= MAX_IDE_FILES) break;
        const availableName = getAvailableIdeFileName(candidate.name, nextFiles);
        const importedFile = createImportedIdeFile(
          availableName,
          candidate.content
        );
        nextFiles.push(importedFile);
        importedFiles.push(importedFile);
      }

      if (importedFiles.length === 0) {
        toast.error(`You can keep up to ${MAX_IDE_FILES} files in the workspace.`);
        return;
      }

      setFiles(nextFiles);
      setActiveFileId(importedFiles[0].id);
      setCursor({ line: 1, column: 1 });
      setIsConsoleOpen(true);
      toast.success(
        importedFiles.length === 1
          ? `${importedFiles[0].name} imported`
          : `${importedFiles.length} files imported`
      );

      const skippedTotal =
        skippedForSize +
        skippedBinary +
        skippedRead +
        skippedOverflow +
        (candidates.length - importedFiles.length);
      if (skippedTotal > 0) {
        toast.message("Some files were skipped", {
          description: `Use text/code files up to ${MAX_IDE_FILE_LABEL}, with a maximum of ${MAX_IDE_FILES} files.`,
        });
      }
    } finally {
      setIsImporting(false);
    }
  }

  function handleFileInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selectedFiles = event.target.files
      ? Array.from(event.target.files)
      : [];
    event.target.value = "";
    void importLocalFiles(selectedFiles);
  }

  function handleDragEnter(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFiles(true);
  }

  function handleDragOver(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }

  function handleDragLeave(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer.types.includes("Files")) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingFiles(false);
  }

  function handleDrop(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFiles(false);
    const droppedFiles = event.dataTransfer.files
      ? Array.from(event.dataTransfer.files)
      : [];
    if (droppedFiles.length > 0) void importLocalFiles(droppedFiles);
  }

  function toggleSidebar() {
    setIsSidebarCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch (error) {
        console.error("Failed to save sidebar preference:", error);
      }
      return next;
    });
  }

  function toggleIdeNavigation() {
    setIsNavCollapsed((current) => {
      const next = !current;
      writeIdeNavCollapsed(next);
      return next;
    });
  }

  const handleMarlineApply = useCallback(
    (actions: MarlineEditAction[], messageId: string): MarlineActionResult[] => {
      const snapshot = {
        files: filesRef.current.map((file) => ({ ...file })),
        activeFileId: activeFileIdRef.current,
      };
      const outcome = applyMarlineEdits(filesRef.current, actions);
      if (outcome.applied > 0) {
        marlineSnapshotsRef.current.set(messageId, snapshot);
        setFiles(outcome.files);
        const activeStillExists = outcome.files.some(
          (file) => file.id === activeFileIdRef.current
        );
        if (!activeStillExists) {
          const created = outcome.results.find(
            (result) => result.ok && result.created && result.fileId
          );
          if (created?.fileId) setActiveFileId(created.fileId);
        }
      }
      return outcome.results;
    },
    []
  );

  const handleMarlineUndo = useCallback((messageId: string): boolean => {
    const snapshot = marlineSnapshotsRef.current.get(messageId);
    if (!snapshot) return false;
    marlineSnapshotsRef.current.delete(messageId);
    setFiles(snapshot.files);
    if (snapshot.activeFileId) setActiveFileId(snapshot.activeFileId);
    return true;
  }, []);

  function applyExtension(extension: string) {
    setAttemptedSubmit(false);
    const current = cleanIdeFileName(nameInput);
    const dotIndex = current.lastIndexOf(".");
    const base = dotIndex > 0 ? current.slice(0, dotIndex) : current;
    setNameInput(`${base || "untitled"}${extension}`);
  }

  function handleFileDialogSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttemptedSubmit(true);
    const name = cleanIdeFileName(nameInput);
    const error = getIdeFileNameError(name, files, renameFileId ?? undefined);
    if (error) return;

    if (dialogMode === "create") {
      if (files.length >= MAX_IDE_FILES) {
        toast.error(`You can keep up to ${MAX_IDE_FILES} files in the workspace.`);
        return;
      }
      const file = createIdeFile(name);
      setFiles((previous) => [...previous, file]);
      setActiveFileId(file.id);
      setCursor({ line: 1, column: 1 });
      setIsConsoleOpen(true);
      toast.success(`${file.name} created`);
    } else if (dialogMode === "rename" && renameFileId) {
      const currentFile = files.find((file) => file.id === renameFileId);
      if (!currentFile) {
        closeFileDialog();
        return;
      }
      const nextType = detectIdeFileType(name);
      const nextContent =
        nextType.kind === "jupyter" && !currentFile.content.trim()
          ? createEmptyNotebookContent()
          : currentFile.content;
      setFiles((previous) =>
        previous.map((file) =>
          file.id === renameFileId
            ? { ...file, name, content: nextContent, updatedAt: Date.now() }
            : file
        )
      );
      toast.success(`Renamed to ${name}`);
    }

    closeFileDialog();
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    const index = files.findIndex((file) => file.id === deleteTarget.id);
    const nextFiles = files.filter((file) => file.id !== deleteTarget.id);
    const deletedName = deleteTarget.name;
    const deletedId = deleteTarget.id;
    const wasSaved = savedFilesRef.current.some(
      (file) => file.id === deletedId
    );

    setFiles(nextFiles);
    setRunStates((previous) => {
      const next = { ...previous };
      delete next[deletedId];
      return next;
    });
    if (activeFileId === deletedId) {
      const replacement =
        nextFiles[index] ?? nextFiles[index - 1] ?? nextFiles[0] ?? null;
      setActiveFileId(replacement ? replacement.id : null);
      setCursor({ line: 1, column: 1 });
    }
    setDeleteFileId(null);
    toast.success(
      wasSaved
        ? `${deletedName} removed. Save to delete it from the cloud.`
        : `${deletedName} deleted`
    );
  }

  async function handleCopy() {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      toast.success("File contents copied.");
    } catch {
      toast.error("Clipboard access was blocked by the browser.");
    }
  }

  function handleDownload() {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = activeFile.name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`${activeFile.name} downloaded.`);
  }

  const editorPlaceholder = activeType
    ? activeType.runnable
      ? `Start writing ${activeType.label}… Press Ctrl/⌘ + Enter to run.`
      : `Write ${activeType.label.toLowerCase()} content…`
    : "";
  const activeShareUrl =
    activeFile?.shareToken && typeof window !== "undefined"
      ? `${window.location.origin}/share/ide/${activeFile.shareToken}`
      : "";

  return (
    <main
      className={cn(
        "ide-scroll-root relative h-[calc(100dvh-4rem)] min-h-[600px] w-full overflow-hidden md:h-[calc(100dvh-5rem)]",
        isNavCollapsed && "ide-workspace-fullscreen"
      )}
      data-lenis-prevent
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileInputChange}
      />
      <div
        aria-hidden="true"
        className="ide-workspace-grid pointer-events-none absolute inset-0 opacity-60"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-12 h-72 w-72 rounded-full bg-primary/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-primary/5 blur-3xl"
      />

      <div className="group absolute left-1/2 top-0 z-40 flex h-7 w-44 -translate-x-1/2 justify-center">
        <button
          type="button"
          onClick={toggleIdeNavigation}
          aria-label={isNavCollapsed ? "Show navigation bar" : "Hide navigation bar"}
          aria-expanded={!isNavCollapsed}
          aria-controls="chameleon-site-navigation"
          title={isNavCollapsed ? "Show navigation bar" : "Hide navigation bar"}
          className={cn(
            "pointer-events-auto flex h-5 items-center justify-center rounded-b-lg border border-t-0 border-border/60 bg-card/95 px-2.5 text-muted-foreground shadow-md shadow-black/10 backdrop-blur-md transition-all duration-300 ease-out hover:border-primary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
            isNavCollapsed
              ? "translate-y-0 opacity-55 hover:opacity-100"
              : "-translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100"
          )}
        >
          <ChevronUp
            className={cn(
              "h-3.5 w-3.5 transition-transform duration-300",
              isNavCollapsed && "rotate-180"
            )}
          />
        </button>
      </div>

      {isDraggingFiles ? (
        <div className="pointer-events-none absolute inset-2.5 z-50 flex items-center justify-center rounded-[24px] border-2 border-dashed border-primary/60 bg-background/85 p-6 backdrop-blur-md md:inset-4">
          <div className="rounded-2xl border border-primary/25 bg-card/95 px-5 py-4 text-center shadow-xl">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Upload className="h-4 w-4" />
            </div>
            <p className="mt-2.5 text-sm font-semibold text-foreground">
              Drop files to import
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Any text or code extension · up to {MAX_IDE_FILE_LABEL} per file
            </p>
          </div>
        </div>
      ) : null}

      <div className="relative mx-auto flex h-full w-full max-w-[1680px] flex-col p-2.5 md:p-4">
        <section className="relative flex min-h-0 min-w-0 flex-1 gap-2.5 lg:gap-3">
          {!hydrated ? (
            <div className="flex flex-1 items-center justify-center rounded-[26px] border border-border/60 bg-card/85 shadow-2xl shadow-black/5 backdrop-blur-md">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading workspace…
              </div>
            </div>
          ) : (
            <>
              <aside
                className={cn(
                  "hidden shrink-0 flex-col overflow-hidden rounded-[26px] border border-border/60 bg-card/85 shadow-2xl shadow-black/5 backdrop-blur-md transition-[width] duration-300 ease-out motion-reduce:transition-none lg:flex",
                  isSidebarCollapsed ? "w-[64px]" : "w-[250px]"
                )}
              >
                {isSidebarCollapsed ? (
                  <div className="flex items-center justify-center border-b border-border/60 px-2 py-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full"
                      onClick={toggleSidebar}
                      title="Expand sidebar"
                      aria-label="Expand sidebar"
                    >
                      <PanelLeftOpen className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="border-b border-border/60 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                          Workspace
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold">
                          Files
                          <span className="rounded-full border border-border/50 bg-background/60 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                            {files.length}/{MAX_IDE_FILES}
                          </span>
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                        onClick={toggleSidebar}
                        title="Collapse sidebar"
                        aria-label="Collapse sidebar"
                      >
                        <PanelLeftClose className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-full px-2.5 text-xs"
                        onClick={openCreateDialog}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        New
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-full px-2.5 text-xs"
                        onClick={openImportPicker}
                        disabled={isImporting || files.length >= MAX_IDE_FILES}
                      >
                        {isImporting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        Import
                      </Button>
                    </div>
                  </div>
                )}

                {isSidebarCollapsed ? (
                  <div className="ide-scrollbar flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-y-auto px-2 py-2">
                    {files.length === 0 ? (
                      <button
                        type="button"
                        onClick={openCreateDialog}
                        title="Create a file"
                        aria-label="Create a file"
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-border/70 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                      >
                        <FilePlus2 className="h-4 w-4" />
                      </button>
                    ) : (
                      files.map((file) => {
                        const type = detectIdeFileType(file.name);
                        const isActive = file.id === activeFileId;
                        return (
                          <button
                            key={file.id}
                            type="button"
                            onClick={() => selectFile(file.id)}
                            title={`${file.name} · ${type.label}`}
                            aria-label={`Open ${file.name}`}
                            className={cn(
                              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors",
                              isActive
                                ? "border-primary/30 bg-primary/10"
                                : "border-transparent hover:border-border/60 hover:bg-background/60"
                            )}
                          >
                            <IdeFileIcon filename={file.name} size="md" />
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : (
                <div className="ide-scrollbar min-h-0 flex-1 overflow-y-auto px-2 py-2">
                  {files.length === 0 ? (
                    <div className="flex h-full min-h-[190px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border/70 bg-background/20 p-4 text-center">
                      <FilePlus2 className="h-5 w-5 text-muted-foreground" />
                      <p className="text-xs font-medium">No files yet</p>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Create a file with a starter template or import one from your
                        device.
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-full px-3 text-[11px]"
                          onClick={openCreateDialog}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          New file
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-full px-3 text-[11px]"
                          onClick={openImportPicker}
                          disabled={isImporting || files.length >= MAX_IDE_FILES}
                        >
                          {isImporting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          Import
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <ul className="space-y-1">
                      {files.map((file) => {
                        const type = detectIdeFileType(file.name);
                        const isActive = file.id === activeFileId;

                        return (
                          <li key={file.id}>
                            <div
                              className={cn(
                                "group flex items-center gap-1 rounded-xl border px-1.5 py-1.5 transition-colors",
                                isActive
                                  ? "border-primary/25 bg-primary/10"
                                  : "border-transparent hover:border-border/60 hover:bg-background/50"
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => selectFile(file.id)}
                                className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                                title={file.name}
                              >
                                <IdeFileIcon filename={file.name} size="sm" />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-xs font-medium text-foreground">
                                    {file.name}
                                  </span>
                                  <span className="block truncate text-[10px] text-muted-foreground">
                                    {type.label}
                                  </span>
                                </span>
                              </button>
                              <div className="flex shrink-0 items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                                <button
                                  type="button"
                                  onClick={() => openRenameDialog(file)}
                                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground"
                                  title="Rename"
                                  aria-label={`Rename ${file.name}`}
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteFileId(file.id)}
                                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                                  title="Delete"
                                  aria-label={`Delete ${file.name}`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
                )}

                {isSidebarCollapsed ? (
                  <div className="flex flex-col items-center gap-1 border-t border-border/60 py-2">
                    <button
                      type="button"
                      onClick={openCreateDialog}
                      title="New file"
                      aria-label="New file"
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={openImportPicker}
                      disabled={isImporting || files.length >= MAX_IDE_FILES}
                      title="Import local files"
                      aria-label="Import local files"
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {isImporting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                    </button>
                    <span
                      title="Cloud workspace — press Save to sync changes"
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-border/50 bg-background/40 text-primary"
                    >
                      <Cloud className="h-3.5 w-3.5" />
                    </span>
                  </div>
                ) : (
                  <div className="border-t border-border/60 p-3">
                    <div className="rounded-2xl border border-border/50 bg-background/40 p-3 text-[11px] leading-relaxed text-muted-foreground">
                      <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <Cloud className="h-3.5 w-3.5 text-primary" />
                        Cloud workspace
                      </p>
                      Your files are stored privately in your account. Nothing is
                      autosaved — press Save (Ctrl/⌘ + S) to sync your latest changes.
                    </div>
                  </div>
                )}
              </aside>

              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[26px] border border-border/60 bg-card/85 shadow-2xl shadow-black/5 backdrop-blur-md">
                <div className="ide-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-border/60 bg-card/50 px-2.5 py-2 lg:hidden">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 shrink-0 rounded-full px-3 text-xs"
                    onClick={openCreateDialog}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 shrink-0 rounded-full px-3 text-xs"
                    onClick={openImportPicker}
                    disabled={isImporting || files.length >= MAX_IDE_FILES}
                  >
                    {isImporting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Import
                  </Button>
                  <Button
                    type="button"
                    variant={isMarlineOpen ? "default" : "outline"}
                    size="sm"
                    className="h-8 shrink-0 rounded-full px-3 text-xs"
                    onClick={() => setIsMarlineOpen((value) => !value)}
                    aria-pressed={isMarlineOpen}
                    title="Toggle Marline coding assistant"
                  >
                    <Image
                      src="/images/chameleon/01_chameleon_front.webp"
                      alt=""
                      width={20}
                      height={20}
                      className="h-[18px] w-[18px] rounded-full object-contain"
                      aria-hidden="true"
                    />
                    Marline
                  </Button>
                  {files.map((file) => {
                    const isActive = file.id === activeFileId;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => selectFile(file.id)}
                        className={cn(
                          "flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                          isActive
                            ? "border-primary/30 bg-primary/10 text-foreground"
                            : "border-border/50 bg-background/40 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <IdeFileIcon filename={file.name} size="sm" />
                        <span className="max-w-[130px] truncate">{file.name}</span>
                      </button>
                    );
                  })}
                  {files.length === 0 ? (
                    <span className="px-1 text-[11px] text-muted-foreground">
                      No files yet
                    </span>
                  ) : null}
                </div>

                <div className="flex min-h-[54px] flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-background/25 px-3 py-2 md:px-4">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {activeFile && activeType ? (
                      <>
                        <IdeFileIcon filename={activeFile.name} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {activeFile.name}
                            </p>
                            {activeFileDirty ? (
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                                title="Unsaved changes"
                                aria-label="Unsaved changes"
                              />
                            ) : null}
                            <span
                              className={cn(
                                "hidden shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium sm:inline-flex",
                                activeType.runnable
                                  ? "border-primary/25 bg-primary/10 text-primary"
                                  : "border-border/60 bg-muted/50 text-muted-foreground"
                              )}
                            >
                              {activeType.runnable ? "Runnable" : "Preview"}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {activeType.label} · {activeType.description}
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/60 bg-muted/50 text-muted-foreground">
                          <FileCode2 className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold">Workspace</p>
                          <p className="text-[11px] text-muted-foreground">
                            No file selected
                          </p>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {activeType?.kind === "markdown" ? (
                      <div
                        className="flex items-center rounded-full border border-border/60 bg-muted/40 p-0.5"
                        role="group"
                        aria-label="Markdown view mode"
                      >
                        <Button
                          type="button"
                          variant={
                            markdownViewMode === "preview" ? "default" : "ghost"
                          }
                          size="sm"
                          className="h-8 rounded-full px-3 text-xs"
                          onClick={() => setMarkdownViewMode("preview")}
                          aria-pressed={markdownViewMode === "preview"}
                        >
                          Preview
                        </Button>
                        <Button
                          type="button"
                          variant={
                            markdownViewMode === "edit" ? "default" : "ghost"
                          }
                          size="sm"
                          className="h-8 rounded-full px-3 text-xs"
                          onClick={() => setMarkdownViewMode("edit")}
                          aria-pressed={markdownViewMode === "edit"}
                        >
                          Edit
                        </Button>
                      </div>
                    ) : null}
                    <Button
                      type="button"
                      variant={isMarlineOpen ? "default" : "outline"}
                      size="sm"
                      className="h-9 rounded-full px-3 text-xs"
                      onClick={() => setIsMarlineOpen((value) => !value)}
                      aria-pressed={isMarlineOpen}
                      title="Toggle Marline coding assistant"
                    >
                      <Image
                        src="/images/chameleon/01_chameleon_front.webp"
                        alt=""
                        width={20}
                        height={20}
                        className="h-[18px] w-[18px] rounded-full object-contain"
                        aria-hidden="true"
                      />
                      <span className="hidden sm:inline">Marline</span>
                    </Button>
                    <div className="mx-1 hidden h-5 w-px bg-border/70 sm:block" />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full"
                      onClick={openImportPicker}
                      disabled={isImporting || files.length >= MAX_IDE_FILES}
                      title="Import local files"
                      aria-label="Import local files"
                    >
                      {isImporting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full"
                      onClick={() => void handleCopy()}
                      disabled={!activeFile}
                      title="Copy file contents"
                      aria-label="Copy file contents"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full"
                      onClick={handleDownload}
                      disabled={!activeFile}
                      title="Download file"
                      aria-label="Download file"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full"
                      onClick={() => activeFile && openRenameDialog(activeFile)}
                      disabled={!activeFile}
                      title="Rename file"
                      aria-label="Rename file"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => activeFile && setDeleteFileId(activeFile.id)}
                      disabled={!activeFile}
                      title="Delete file"
                      aria-label="Delete file"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full"
                      onClick={openShareDialog}
                      disabled={!activeFile}
                      title="Share file with a read-only link"
                      aria-label="Share file"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </Button>
                    <div className="mx-1 hidden h-5 w-px bg-border/70 sm:block" />
                    <Button
                      type="button"
                      variant={isDirty ? "default" : "outline"}
                      size="sm"
                      className="h-9 rounded-full px-3 text-xs sm:px-3.5"
                      onClick={() => void saveNow()}
                      disabled={
                        !hydrated || saveState === "saving" || !isDirty
                      }
                      title={
                        isDirty
                          ? "Save workspace to the cloud (Ctrl/⌘ + S)"
                          : "All changes are saved"
                      }
                    >
                      {saveState === "saving" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isDirty ? (
                        <CloudUpload className="h-3.5 w-3.5" />
                      ) : (
                        <Cloud className="h-3.5 w-3.5" />
                      )}
                      {saveState === "saving"
                        ? "Saving…"
                        : isDirty
                          ? "Save"
                          : "Saved"}
                    </Button>
                    {isRunning ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        className="h-9 rounded-full px-3.5 text-xs sm:px-4"
                        onClick={stopActiveRun}
                        title="Stop execution"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        {activeType?.kind === "jupyter" ? "Stop all" : "Stop"}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        className="h-9 rounded-full px-3.5 text-xs sm:px-4"
                        onClick={() => void runActiveFile()}
                        disabled={!activeFile || !activeType?.runnable}
                        title={
                          activeFile && activeType?.runnable
                            ? "Run code (Ctrl/⌘ + Enter)"
                            : activeFile
                              ? "This file type can't be executed"
                              : "Select or create a file first"
                        }
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        {activeType?.kind === "jupyter" ? "Run all" : "Run"}
                      </Button>
                    )}
                  </div>
                </div>

                {activeFile && activeType ? (
                  <div className="relative flex min-h-0 flex-1 flex-col">
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background/30">
                      {!activeType.runnable && activeType.kind !== "markdown" ? (
                        <div className="flex items-center gap-1.5 border-b border-border/50 bg-muted/30 px-3 py-1.5 text-[11px] text-muted-foreground">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          Preview only — execution is not supported for {activeType.label} files.
                        </div>
                      ) : null}
                      {activeType.kind === "jupyter" ? (
                        <NotebookEditor
                          content={activeFile.content}
                          onChange={updateActiveContent}
                          onRunCell={(index) => void runActiveFile(index)}
                          isRunning={isRunning}
                          runningCellIndex={runningCellIndex}
                          kernelState={kernelState}
                          onRestartKernel={() => void restartNotebookKernel()}
                          onStop={stopActiveRun}
                        />
                      ) : activeType.kind === "markdown" &&
                        markdownViewMode === "preview" ? (
                        <div
                          className="ide-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain"
                          onDoubleClick={() => setMarkdownViewMode("edit")}
                          title="Double-click to edit Markdown"
                        >
                          {activeFile.content.trim() ? (
                            <div className="mx-auto w-full max-w-4xl px-3 py-5 md:px-6 md:py-7">
                              <NotebookRichMarkdown text={activeFile.content} />
                            </div>
                          ) : (
                            <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 p-6 text-center">
                              <p className="text-sm font-medium text-foreground">
                                This Markdown file is empty.
                              </p>
                              <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                                Switch to Edit to write Markdown and LaTeX, then
                                return to Preview to see it rendered.
                              </p>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => setMarkdownViewMode("edit")}
                              >
                                Edit Markdown
                              </Button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="ide-code-surface min-h-0 flex-1">
                          <CodeEditor
                            language={activeType.runtime}
                            filename={activeFile.name}
                            value={activeFile.content}
                            onChange={updateActiveContent}
                            onCursorChange={setCursor}
                            placeholder={editorPlaceholder}
                          />
                        </div>
                      )}
                    </div>

                    {activeType.kind === "markdown" ? null : (
                    <div
                      aria-hidden={!isConsoleOpen}
                      className={cn(
                        "flex shrink-0 flex-col overflow-hidden bg-card/50 transition-[height,opacity] duration-200 ease-out",
                        isConsoleOpen
                          ? "border-t border-border/60 opacity-100"
                          : "pointer-events-none border-t-0 opacity-0"
                      )}
                      style={{
                        height: isConsoleOpen ? consoleHeight : 0,
                        maxHeight: "58%",
                      }}
                    >
                      <div
                        role="separator"
                        aria-orientation="horizontal"
                        aria-label="Resize console"
                        title="Drag to resize console"
                        onPointerDown={beginConsoleResize}
                        className="flex h-2 shrink-0 cursor-row-resize touch-none items-center justify-center transition-colors hover:bg-primary/10"
                      >
                        <span className="h-1 w-10 rounded-full bg-border" />
                      </div>
                      <div className="min-h-0 flex-1">
                        <TerminalPanel
                          activeFile={activeFile}
                          activeType={activeType}
                          runState={activeRunState}
                          session={terminalSessions[activeFile.id]}
                          inputValue={terminalInput}
                          onInputChange={setTerminalInput}
                          onSubmitInput={submitTerminalInput}
                          onClear={() =>
                            updateTerminalSession(activeFile.id, (session) => ({
                              ...session,
                              entries: [],
                            }))
                          }
                          isRunningOtherFile={isRunning && runningFileId !== activeFile.id}
                          onClose={() => setIsConsoleOpen(false)}
                          onStop={stopActiveRun}
                        />
                      </div>
                    </div>
                    )}
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 items-center justify-center p-6">
                    <div className="w-full max-w-md rounded-3xl border border-dashed border-border/70 bg-background/30 p-7 text-center shadow-sm">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                        <FileCode2 className="h-5 w-5" />
                      </div>
                      <h2 className="mt-4 text-base font-semibold text-foreground">
                        Create a file to get started
                      </h2>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        New files open with a starter template for their language.
                        Imported files are loaded exactly as they are, with any extension like{" "}
                        <span className="font-mono text-foreground/80">.py</span>,{" "}
                        <span className="font-mono text-foreground/80">.java</span>, or{" "}
                        <span className="font-mono text-foreground/80">.ipynb</span>.
                      </p>
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                        <Button type="button" onClick={openCreateDialog}>
                          <Plus className="h-4 w-4" />
                          Create file
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={openImportPicker}
                          disabled={isImporting || files.length >= MAX_IDE_FILES}
                        >
                          {isImporting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Upload className="h-4 w-4" />
                          )}
                          Import local file
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border/60 bg-background/40 px-3 py-1.5 text-[11px] text-muted-foreground md:px-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1.5">
                      {saveState === "saving" ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : saveState === "error" ? (
                        <AlertTriangle className="h-3 w-3 text-destructive" />
                      ) : isDirty ? (
                        <CloudUpload className="h-3 w-3 text-amber-500" />
                      ) : saveState === "saved" ? (
                        <Check className="h-3 w-3 text-primary" />
                      ) : (
                        <Cloud className="h-3 w-3" />
                      )}
                      {saveState === "saving"
                        ? "Saving to cloud…"
                        : saveState === "error"
                          ? "Cloud save failed"
                          : isDirty
                            ? "Unsaved changes"
                            : saveState === "saved"
                              ? `Saved to cloud${
                                lastSavedAt
                                  ? ` · ${new Date(lastSavedAt).toLocaleTimeString([], {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}`
                                  : ""
                              }`
                              : "Cloud workspace"}
                    </span>
                    <span className="hidden items-center gap-1.5 sm:inline-flex">
                      <Cloud className="h-3 w-3" />
                      {files.length} {files.length === 1 ? "file" : "files"}
                    </span>
                    {activeType ? (
                      <span className="hidden items-center gap-1.5 md:inline-flex">
                        {activeType.label}
                        {activeType.runnable ? "" : " · preview"}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {activeFile ? (
                      <span className="hidden font-mono sm:inline">
                        Ln {cursor.line}, Col {cursor.column}
                      </span>
                    ) : null}
                    {activeFile ? <IdeTabSizeStatus /> : null}
                    {activeFile ? (
                      <span className="hidden font-mono md:inline">UTF-8</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setIsConsoleOpen((open) => !open)}
                      disabled={!activeFile || activeType?.kind === "markdown"}
                      aria-expanded={isConsoleOpen}
                      title={
                        activeType?.kind === "markdown"
                          ? "Terminal is unavailable for Markdown files"
                          : isConsoleOpen
                            ? "Collapse terminal"
                            : "Expand terminal"
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/60 px-2.5 py-1 text-[11px] font-medium transition-colors hover:border-primary/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50",
                        isConsoleOpen ? "text-foreground" : "text-muted-foreground"
                      )}
                    >
                      {activeRunState.status === "running" ||
                      (isRunning && activeFile && runningFileId !== activeFile.id) ? (
                        <Loader2 className="h-3 w-3 animate-spin text-primary" />
                      ) : (
                        <Terminal className="h-3 w-3 text-primary" />
                      )}
                      Terminal
                      <ChevronDown
                        className={cn(
                          "h-3 w-3 transition-transform",
                          !isConsoleOpen && "rotate-180"
                        )}
                      />
                    </button>
                    <IdeSettingsMenu />
                    <span className="inline-flex items-center gap-1.5">
                      <UserRound className="h-3 w-3" />
                      {userName || "Student"}
                    </span>
                  </div>
                </div>
              </div>
              <MarlinePanel
                userName={userName || "Student"}
                files={files}
                activeFileId={activeFileId}
                isOpen={isMarlineOpen}
                width={marlineWidth}
                onWidthChange={(next) =>
                  setMarlineWidth(clampMarlineWidth(next))
                }
                onClose={() => setIsMarlineOpen(false)}
                onApplyActions={handleMarlineApply}
                onUndoActions={handleMarlineUndo}
              />
            </>
          )}
        </section>
      </div>

      <Dialog
        open={dialogMode !== null}
        onOpenChange={(open) => {
          if (!open) closeFileDialog();
        }}
      >
        <DialogContent className="max-w-lg rounded-3xl border-border/60 bg-card/95 backdrop-blur-md">
          <form onSubmit={handleFileDialogSubmit} className="grid gap-4">
            <DialogHeader>
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                  <FilePlus2 className="h-5 w-5" />
                </span>
                <div className="text-left">
                  <DialogTitle className="text-lg">
                    {dialogMode === "rename" ? "Rename file" : "Create a new file"}
                  </DialogTitle>
                  <DialogDescription className="mt-0.5 text-xs">
                    The extension sets the language and icon automatically, and adds a
                    starter template.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="grid gap-2">
              <label
                htmlFor="ide-file-name"
                className="text-xs font-medium text-foreground"
              >
                File name
              </label>
              <Input
                id="ide-file-name"
                value={nameInput}
                onChange={(event) => {
                  setNameInput(event.target.value);
                  if (attemptedSubmit) setAttemptedSubmit(false);
                }}
                placeholder="e.g. main.py"
                autoFocus
                autoComplete="off"
                spellCheck={false}
                aria-invalid={Boolean(nameError)}
                className="font-mono"
              />
              {nameError ? (
                <p className="flex items-center gap-1 text-[11px] text-destructive">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  {nameError}
                </p>
              ) : null}
              <p className="text-[11px] text-muted-foreground">
                Starter code is added automatically for supported languages. Java class
                names match the file name.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {EXTENSION_HINTS.map((extension) => (
                  <button
                    key={extension}
                    type="button"
                    onClick={() => applyExtension(extension)}
                    className="rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-foreground"
                  >
                    {extension}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-border/60 bg-background/50 p-3">
              <IdeFileIcon filename={dialogPreviewName} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {dialogType ? dialogType.label : "Choose a file name"}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {dialogType
                    ? dialogType.description
                    : "The file type and icon update as you type."}
                </p>
              </div>
              {dialogType ? (
                <span
                  className={cn(
                    "ml-auto shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                    dialogType.runnable
                      ? "border-primary/25 bg-primary/10 text-primary"
                      : "border-border/60 bg-muted/50 text-muted-foreground"
                  )}
                >
                  {dialogType.runnable ? "Runnable" : "Preview only"}
                </span>
              ) : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeFileDialog}>
                Cancel
              </Button>
              <Button type="submit">
                {dialogMode === "rename" ? "Save name" : "Create file"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={shareOpen}
        onOpenChange={(open) => {
          setShareOpen(open);
          if (!open) setShareError(null);
        }}
      >
        <DialogContent className="max-w-lg rounded-3xl border-border/60 bg-card/95 backdrop-blur-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                <Share2 className="h-5 w-5" />
              </span>
              <div className="text-left">
                <DialogTitle className="text-lg">Share file</DialogTitle>
                <DialogDescription className="mt-0.5 text-xs">
                  Create a read-only link. This is normal sharing, not
                  collaborative editing.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {activeFile && activeType ? (
            <div className="grid gap-4">
              <div className="flex items-center gap-3 rounded-2xl border border-border/60 bg-background/50 p-3">
                <IdeFileIcon filename={activeFile.name} size="lg" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {activeFile.name}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {activeType.label}
                  </p>
                </div>
                {activeFile.shareEnabled ? (
                  <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                    <Globe className="h-3 w-3" />
                    Link on
                  </span>
                ) : (
                  <span className="ml-auto shrink-0 rounded-full border border-border/60 bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    Private
                  </span>
                )}
              </div>

              {activeFileDirty ? (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                  <p className="flex items-start gap-2 font-medium">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    You have unsaved changes in this file.
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed opacity-90">
                    Share links always show your last saved version. Save this
                    file first so recipients see your latest edits.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="mt-2.5 h-8 rounded-full px-3 text-[11px]"
                    onClick={() => void saveNow()}
                    disabled={saveState === "saving"}
                  >
                    {saveState === "saving" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CloudUpload className="h-3.5 w-3.5" />
                    )}
                    {saveState === "saving" ? "Saving…" : "Save changes"}
                  </Button>
                </div>
              ) : activeFile.shareEnabled && activeFile.shareToken ? (
                <div className="grid gap-2">
                  <label
                    htmlFor="ide-share-link"
                    className="text-xs font-medium text-foreground"
                  >
                    Read-only link
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id="ide-share-link"
                      readOnly
                      value={activeShareUrl}
                      onFocus={(event) => event.currentTarget.select()}
                      aria-label="Share link"
                      className="font-mono text-[11px]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="h-9 shrink-0 rounded-full px-3 text-xs"
                      onClick={() => void handleCopyShareLink()}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </Button>
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Anyone with this link can view and copy the file to their own
                    workspace. They can&apos;t edit yours. Turning sharing off
                    invalidates the link immediately.
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <a
                      href={activeShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "h-8 rounded-full px-3 text-[11px]"
                      )}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open preview
                    </a>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-full px-3 text-[11px] text-destructive hover:text-destructive"
                      onClick={() => void handleToggleShare(false)}
                      disabled={shareBusy}
                    >
                      {shareBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-3.5 w-3.5" />
                      )}
                      Stop sharing
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Generate a secret link that lets anyone view this file
                    read-only. Only you can edit or delete it. Recipients can
                    copy it into their own workspace.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 w-fit rounded-full px-4 text-xs"
                    onClick={() => void handleToggleShare(true)}
                    disabled={shareBusy || activeFileDirty}
                  >
                    {shareBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    {shareBusy ? "Creating link…" : "Create read-only link"}
                  </Button>
                </div>
              )}

              {shareError ? (
                <p className="flex items-center gap-1 text-[11px] text-destructive">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  {shareError}
                </p>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShareOpen(false)}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteFileId(null);
        }}
      >
        <AlertDialogContent className="rounded-3xl border-border/60 bg-card/95 backdrop-blur-md sm:rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the file from your workspace. Press Save to
              permanently delete it from the cloud — deleting a file also
              invalidates any share link it had. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className={buttonVariants({ variant: "destructive" })}
            >
              Delete file
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
