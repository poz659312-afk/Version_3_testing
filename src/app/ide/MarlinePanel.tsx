"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  FileCode2,
  Loader2,
  RotateCcw,
  SendHorizontal,
  Square,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { IdeFile } from "@/lib/ide-files";
import {
  DAILY_AI_CREDITS,
  MARLINE_MIN_CREDITS_PER_MESSAGE,
} from "@/lib/marline-credit-policy";
import {
  buildMarlineContextFiles,
  getMarlineActionPreview,
  getVisibleMarlineText,
  isMarlineBlockOpen,
  parseMarlineActions,
  stripMarlineBlocks,
  summarizeMarlineApplyResults,
  type MarlineActionResult,
  type MarlineContextScope,
  type MarlineEditAction,
} from "@/lib/ide-marline";
import IdeFileIcon from "./IdeFileIcon";

const MarlineMarkdownRenderer = dynamic(
  () =>
    import("@/components/MarlineMarkdownRenderer").then(
      (mod) => mod.MarlineMarkdownRenderer
    ),
  { ssr: false }
);

const CHAT_STORAGE_KEY = "chameleon_ide_marline_chat_v1";
const SCOPE_STORAGE_KEY = "chameleon_ide_marline_scope";
const MAX_HISTORY_MESSAGES = 12;
const MAX_STORED_MESSAGES = 40;
const MAX_STORED_CHARS = 180_000;

const MARLINE_AVATAR_FRONT = "/images/chameleon/01_chameleon_front.webp";
const MARLINE_AVATAR_WAVING = "/images/chameleon/02_chameleon_waving.webp";
const MARLINE_AVATAR_THINKING = "/images/chameleon/03_chameleon_thinking.webp";
const MARLINE_AVATAR_LAPTOP = "/images/chameleon/05_chameleon_laptop.webp";
const MARLINE_AVATAR_IDEA = "/images/chameleon/09_chameleon_idea.webp";

function getMarlineAvatar(content: string, isThinking: boolean): string {
  if (isThinking) return MARLINE_AVATAR_THINKING;
  if (content.includes("```")) return MARLINE_AVATAR_LAPTOP;
  if (content.includes("**") || content.includes("#")) return MARLINE_AVATAR_IDEA;
  return MARLINE_AVATAR_FRONT;
}

interface MarlineChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

type MarlineActionStatus = "pending" | "applied" | "reverted" | "dismissed";

interface MarlinePanelProps {
  userName: string;
  files: IdeFile[];
  activeFileId: string | null;
  isOpen: boolean;
  width: number;
  onWidthChange: (width: number) => void;
  onClose: () => void;
  onApplyActions: (
    actions: MarlineEditAction[],
    messageId: string
  ) => MarlineActionResult[];
  onUndoActions: (messageId: string) => boolean;
}

interface MarlineActionListProps {
  messageId: string;
  actions: MarlineEditAction[];
  files: IdeFile[];
  status: MarlineActionStatus;
  errors: string[];
  onApply: (messageId: string, actions: MarlineEditAction[]) => void;
  onUndo: (messageId: string) => void;
  onDismiss: (messageId: string) => void;
}

function createMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `marline-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function TypingIndicator({ label }: { label: string }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-background/60 px-3 py-1.5 text-[11px] text-muted-foreground">
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span className="ide-marline-dot" />
        <span className="ide-marline-dot [animation-delay:140ms]" />
        <span className="ide-marline-dot [animation-delay:280ms]" />
      </span>
      {label}
    </div>
  );
}

function MarlineActionList({
  messageId,
  actions,
  files,
  status,
  errors,
  onApply,
  onUndo,
  onDismiss,
}: MarlineActionListProps) {
  const previews = useMemo(
    () => actions.map((action) => getMarlineActionPreview(action, files)),
    [actions, files]
  );
  const pending = status === "pending";

  return (
    <div className="mt-2 overflow-hidden rounded-2xl border border-primary/25 bg-background/60">
      <div className="flex items-center gap-2 border-b border-border/50 bg-primary/[0.06] px-3 py-2">
        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span className="text-[11.5px] font-semibold text-foreground">
          {actions.length === 1
            ? "Proposed change"
            : `Proposed changes (${actions.length})`}
        </span>
        <span
          className={cn(
            "ms-auto shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide",
            status === "applied"
              ? "bg-emerald-500/10 text-emerald-500"
              : status === "pending"
                ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                : "bg-muted text-muted-foreground"
          )}
        >
          {status === "applied"
            ? "Applied"
            : status === "reverted"
              ? "Reverted"
              : status === "dismissed"
                ? "Discarded"
                : "Needs approval"}
        </span>
      </div>

      <ul className="divide-y divide-border/50">
        {actions.map((action, index) => {
          const preview = previews[index];
          return (
            <li key={`${messageId}-${index}`} className="px-3 py-2">
              <div className="flex items-center gap-2">
                <IdeFileIcon filename={preview.name} size="sm" />
                <span className="min-w-0 truncate font-mono text-[11.5px] font-medium text-foreground">
                  {preview.name}
                </span>
                <span className="shrink-0 rounded-full border border-border/60 bg-muted/40 px-1.5 py-0.5 text-[9.5px] font-medium text-muted-foreground">
                  {preview.label ??
                    (preview.exists
                      ? preview.kind === "edit"
                        ? "Edit"
                        : "Rewrite"
                      : "New file")}
                </span>
                <span className="ms-auto flex shrink-0 items-center gap-1.5 font-mono text-[10px]">
                  <span className="text-emerald-500">+{preview.added}</span>
                  <span className="text-rose-500">−{preview.removed}</span>
                </span>
              </div>
              <details className="group mt-1.5">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[10.5px] font-medium text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
                  <ChevronDown
                    className="h-3 w-3 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                  Preview resulting file
                </summary>
                <pre
                  dir="ltr"
                  className="ide-scrollbar mt-1.5 max-h-48 overflow-auto whitespace-pre rounded-xl border border-border/60 bg-card/80 p-2.5 text-left font-mono text-[10.5px] leading-relaxed text-foreground/90"
                >
                  {preview.previewText || "(empty file)"}
                </pre>
              </details>
            </li>
          );
        })}
      </ul>

      {errors.length > 0 && pending ? (
        <ul className="space-y-1 border-t border-destructive/20 bg-destructive/5 px-3 py-2 text-[10.5px] leading-relaxed text-destructive">
          {errors.map((message, index) => (
            <li key={index} className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{message}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-border/50 bg-background/40 px-3 py-2">
        {pending ? (
          <>
            <button
              type="button"
              onClick={() => onApply(messageId, actions)}
              className="inline-flex h-7 items-center gap-1.5 rounded-full bg-primary px-3 text-[11px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              Apply {actions.length > 1 ? "all" : "change"}
            </button>
            <button
              type="button"
              onClick={() => onDismiss(messageId)}
              className="inline-flex h-7 items-center rounded-full border border-border/60 px-3 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              Discard
            </button>
            <span className="ms-auto hidden text-[10px] text-muted-foreground sm:inline">
              Review before applying
            </span>
          </>
        ) : status === "applied" ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-500">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Applied to workspace
            </span>
            <button
              type="button"
              onClick={() => onUndo(messageId)}
              className="ms-auto inline-flex h-7 items-center gap-1.5 rounded-full border border-border/60 px-3 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              <Undo2 className="h-3 w-3" aria-hidden="true" />
              Undo
            </button>
          </>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            {status === "reverted"
              ? "Changes were reverted."
              : "Changes were discarded."}
          </span>
        )}
      </div>
    </div>
  );
}

export default function MarlinePanel({
  userName,
  files,
  activeFileId,
  isOpen,
  width,
  onWidthChange,
  onClose,
  onApplyActions,
  onUndoActions,
}: MarlinePanelProps) {
  const [messages, setMessages] = useState<MarlineChatMessage[]>([]);
  const [statuses, setStatuses] = useState<Record<string, MarlineActionStatus>>({});
  const [errorsByMessage, setErrorsByMessage] = useState<Record<string, string[]>>({});
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [scope, setScope] = useState<MarlineContextScope>("workspace");
  const [hydrated, setHydrated] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const pointerDragRef = useRef<{
    startX: number;
    startWidth: number;
    isRtl: boolean;
  } | null>(null);

  useEffect(() => {
    const node = shellRef.current;
    if (!node) return;
    node.toggleAttribute("inert", !isOpen);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const loadCredits = async () => {
      try {
        const response = await fetch("/api/ai", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json().catch(() => null);
        if (!cancelled && data && typeof data.credits === "number") {
          setCreditsRemaining(Math.max(0, data.credits));
        }
      } catch (error) {
        console.error("Failed to load AI credits:", error);
      }
    };
    void loadCredits();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const activeFile = useMemo(
    () => files.find((file) => file.id === activeFileId) ?? null,
    [files, activeFileId]
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CHAT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          messages?: unknown;
          statuses?: unknown;
        };
        if (Array.isArray(parsed.messages)) {
          const restored: MarlineChatMessage[] = [];
          for (const item of parsed.messages) {
            if (!item || typeof item !== "object") continue;
            const record = item as Record<string, unknown>;
            if (
              (record.role === "user" || record.role === "assistant") &&
              typeof record.content === "string" &&
              typeof record.id === "string"
            ) {
              restored.push({
                id: record.id,
                role: record.role,
                content: record.content,
              });
            }
          }
          setMessages(restored.slice(-MAX_STORED_MESSAGES));
        }
        if (parsed.statuses && typeof parsed.statuses === "object") {
          const restoredStatuses: Record<string, MarlineActionStatus> = {};
          for (const [key, value] of Object.entries(
            parsed.statuses as Record<string, unknown>
          )) {
            if (
              value === "pending" ||
              value === "applied" ||
              value === "reverted" ||
              value === "dismissed"
            ) {
              restoredStatuses[key] = value;
            }
          }
          setStatuses(restoredStatuses);
        }
      }
      const storedScope = localStorage.getItem(SCOPE_STORAGE_KEY);
      if (storedScope === "active" || storedScope === "workspace") {
        setScope(storedScope);
      }
    } catch {
      // Ignore unreadable local chat history.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const stored = messages.slice(-MAX_STORED_MESSAGES);
      let totalChars = stored.reduce((sum, message) => sum + message.content.length, 0);
      while (stored.length > 2 && totalChars > MAX_STORED_CHARS) {
        const removed = stored.shift();
        totalChars -= removed?.content.length ?? 0;
      }
      const usedIds = new Set(stored.map((message) => message.id));
      const storedStatuses: Record<string, MarlineActionStatus> = {};
      for (const [key, value] of Object.entries(statuses)) {
        if (usedIds.has(key)) storedStatuses[key] = value;
      }
      localStorage.setItem(
        CHAT_STORAGE_KEY,
        JSON.stringify({ messages: stored, statuses: storedStatuses })
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [messages, statuses, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(SCOPE_STORAGE_KEY, scope);
    } catch {
      // Ignore storage errors.
    }
  }, [scope, hydrated]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, isStreaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const sendMessage = useCallback(
    async () => {
      const text = input.trim();
      if (!text || isStreaming) return;

      setComposerError(null);
      setInput("");
      const userMessage: MarlineChatMessage = {
        id: createMessageId(),
        role: "user",
        content: text,
      };
      const assistantId = createMessageId();
      const history = [...messages, userMessage]
        .slice(-MAX_HISTORY_MESSAGES)
        .map((message) => ({
          role: message.role,
          content:
            message.role === "assistant"
              ? stripMarlineBlocks(message.content) ||
                "I proposed code changes that were shown as a separate card."
              : message.content,
        }));

      setMessages((previous) => [
        ...previous,
        userMessage,
        { id: assistantId, role: "assistant", content: "" },
      ]);
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const context = buildMarlineContextFiles(files, activeFileId, scope);
        const response = await fetch("/api/ide/marline", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history, context }),
          signal: controller.signal,
        });

        const remainingCreditsHeader = response.headers.get(
          "X-AI-Credits-Remaining"
        );
        if (remainingCreditsHeader !== null) {
          const parsedRemaining = parseInt(remainingCreditsHeader, 10);
          if (Number.isFinite(parsedRemaining)) {
            setCreditsRemaining(Math.max(0, parsedRemaining));
          }
        }

        if (!response.ok) {
          const data = await response.json().catch(() => null);
          const message =
            data && typeof data.error === "string"
              ? data.error
              : `Marline couldn't respond right now (${response.status}).`;
          throw new Error(message);
        }
        if (!response.body) {
          throw new Error("Marline returned an empty response.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let accumulated = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newlineIndex = buffer.indexOf("\n");
          while (newlineIndex !== -1) {
            const line = buffer.slice(0, newlineIndex).trim();
            buffer = buffer.slice(newlineIndex + 1);
            newlineIndex = buffer.indexOf("\n");

            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              const delta = parsed.choices?.[0]?.delta?.content;
              if (typeof delta === "string" && delta) {
                accumulated += delta;
                setMessages((previous) =>
                  previous.map((message) =>
                    message.id === assistantId
                      ? { ...message, content: accumulated }
                      : message
                  )
                );
              }
            } catch {
              // Ignore partial JSON fragments.
            }
          }
        }

        if (!accumulated.trim()) {
          throw new Error("Marline didn't return a response. Please try again.");
        }
      } catch (error) {
        if (controller.signal.aborted) {
          setMessages((previous) =>
            previous.filter(
              (message) =>
                !(message.id === assistantId && !message.content.trim())
            )
          );
        } else {
          const message =
            error instanceof Error
              ? error.message
              : "Something went wrong while talking to Marline.";
          setComposerError(message);
          setMessages((previous) =>
            previous.filter(
              (message) => !(message.id === assistantId && !message.content.trim())
            )
          );
        }
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [activeFileId, files, input, isStreaming, messages, scope]
  );

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleNewChat = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    setStatuses({});
    setErrorsByMessage({});
    setComposerError(null);
    setInput("");
  }, []);

  const handleApply = useCallback(
    (messageId: string, actions: MarlineEditAction[]) => {
      const results = onApplyActions(actions, messageId);
      const failures = results
        .filter((result) => !result.ok)
        .map((result) => result.error ?? "This change could not be applied.");
      const appliedCount = results.filter((result) => result.ok).length;

      setErrorsByMessage((previous) => ({ ...previous, [messageId]: failures }));
      if (appliedCount === 0) {
        toast.error(failures[0] ?? "Marline's changes could not be applied.");
        return;
      }
      setStatuses((previous) => ({ ...previous, [messageId]: "applied" }));
      const summary = summarizeMarlineApplyResults(results);
      toast.success(summary, {
        description: "Changes are in the editor — press Save to sync to the cloud.",
      });
    },
    [onApplyActions]
  );

  const handleUndo = useCallback(
    (messageId: string) => {
      const reverted = onUndoActions(messageId);
      if (!reverted) {
        toast.error("Nothing to undo for this change.");
        return;
      }
      setStatuses((previous) => ({ ...previous, [messageId]: "reverted" }));
      setErrorsByMessage((previous) => {
        const next = { ...previous };
        delete next[messageId];
        return next;
      });
      toast.success("Reverted Marline's changes.");
    },
    [onUndoActions]
  );

  const handleDismiss = useCallback((messageId: string) => {
    setStatuses((previous) => ({ ...previous, [messageId]: "dismissed" }));
    setErrorsByMessage((previous) => {
      const next = { ...previous };
      delete next[messageId];
      return next;
    });
  }, []);

  const handleResizePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const isRtl =
      window.getComputedStyle(event.currentTarget).direction === "rtl";
    pointerDragRef.current = {
      startX: event.clientX,
      startWidth: width,
      isRtl,
    };
    setIsResizing(true);
  };

  const handleResizePointerMove = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    const drag = pointerDragRef.current;
    if (!drag) return;
    const delta = drag.isRtl
      ? event.clientX - drag.startX
      : drag.startX - event.clientX;
    onWidthChange(drag.startWidth + delta);
  };

  const handleResizePointerUp = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    if (!pointerDragRef.current) return;
    pointerDragRef.current = null;
    setIsResizing(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may already be released.
    }
  };

  const handleResizeKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>
  ) => {
    const isRtl =
      window.getComputedStyle(event.currentTarget).direction === "rtl";
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onWidthChange(width + (isRtl ? -20 : 20));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onWidthChange(width + (isRtl ? 20 : -20));
    }
  };

  const handleComposerKeyDown = (
    event: ReactKeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const contextSummary = useMemo(() => {
    if (scope === "active") {
      return activeFile
        ? `Marline sees ${activeFile.name}`
        : "No active file selected";
    }
    const count = files.length;
    return `Marline sees ${count} ${count === 1 ? "file" : "files"} in your workspace`;
  }, [activeFile, files.length, scope]);

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 132)}px`;
  }, [input]);

  return (
    <div
      ref={shellRef}
      aria-hidden={!isOpen}
      className={cn(
        "ide-marline-shell",
        isOpen && "is-open",
        isResizing && "is-resizing"
      )}
      style={{ "--marline-width": `${width}px` } as CSSProperties}
    >
    <aside
      aria-label="Marline coding assistant"
      className="ide-marline-panel relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-[26px] border border-border/60 bg-card/90 shadow-2xl shadow-black/5 backdrop-blur-md"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize Marline panel"
        aria-valuemin={320}
        aria-valuemax={640}
        aria-valuenow={Math.round(width)}
        tabIndex={0}
        title="Drag to resize Marline"
        onPointerDown={handleResizePointerDown}
        onPointerMove={handleResizePointerMove}
        onPointerUp={handleResizePointerUp}
        onPointerCancel={handleResizePointerUp}
        onKeyDown={handleResizeKeyDown}
        className="ide-marline-resize hidden lg:flex"
      />

      <header className="flex items-center gap-2.5 border-b border-border/60 bg-background/50 px-3 py-2.5">
        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/25 bg-gradient-to-br from-primary/15 to-secondary/15 shadow-sm">
          <Image
            src={MARLINE_AVATAR_FRONT}
            alt="Marline"
            width={36}
            height={36}
            className="h-full w-full object-contain p-0.5"
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-semibold leading-tight text-foreground">
            Marline
            <span className="rounded-full border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary">
              Agent
            </span>
          </p>
          <p className="truncate text-[10.5px] text-muted-foreground">
            Coding assistant · reads context · edits with your approval
          </p>
        </div>
        <button
          type="button"
          onClick={handleNewChat}
          disabled={messages.length === 0 && !isStreaming}
          title="New chat"
          aria-label="Start a new chat with Marline"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onClose}
          title="Close Marline"
          aria-label="Close Marline panel"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-card/40 px-3 py-1.5 text-[10.5px] text-muted-foreground">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <FileCode2 className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate">{contextSummary}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {creditsRemaining !== null ? (
            <span
              title={`Each message costs at least ${MARLINE_MIN_CREDITS_PER_MESSAGE} credits. Credits reset daily.`}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                creditsRemaining < MARLINE_MIN_CREDITS_PER_MESSAGE
                  ? "border-destructive/35 bg-destructive/10 text-destructive"
                  : "border-border/60 bg-background/60 text-muted-foreground"
              )}
            >
              {Math.max(0, creditsRemaining)}/{DAILY_AI_CREDITS}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() =>
              setScope((current) =>
                current === "workspace" ? "active" : "workspace"
              )
            }
            title="Switch what Marline can see: whole workspace or active file only"
            className="shrink-0 rounded-full border border-border/60 bg-background/60 px-2 py-0.5 text-[10px] font-medium text-foreground/80 transition-colors hover:border-primary/40 hover:text-foreground"
          >
            {scope === "workspace" ? "All files" : "Active file"}
          </button>
        </span>
      </div>

      <div
        ref={scrollRef}
        className="ide-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3.5 py-4"
      >
        {!hydrated ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-2 py-6 text-center">
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-primary/25 blur-2xl" aria-hidden="true" />
              <span className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-primary/20 bg-gradient-to-br from-primary/15 to-secondary/15 shadow-lg">
                <Image
                  src={MARLINE_AVATAR_WAVING}
                  alt="Marline waving"
                  width={96}
                  height={96}
                  className="h-full w-full object-contain p-1"
                  priority
                />
              </span>
            </div>
            <h3 className="mt-4 text-sm font-semibold text-foreground">
              Hi {userName || "there"}, I&apos;m Marline.
            </h3>
            <p className="mt-1.5 max-w-[290px] text-xs leading-relaxed text-muted-foreground">
              I can read your workspace, explain code, hunt bugs and edit files
              for you. Every change waits for your approval before it lands.
            </p>
            <p className="mt-4 text-[10px] leading-relaxed text-muted-foreground/80">
              Changes are never autosaved — review them, apply, then press Save.
            </p>
          </div>
        ) : (
          messages.map((message, index) => {
            if (message.role === "user") {
              return (
                <div key={message.id} className="flex justify-end">
                  <div
                    dir="auto"
                    className="max-w-[90%] whitespace-pre-wrap break-words rounded-2xl rounded-ee-md border border-primary/20 bg-primary/10 px-3 py-2 text-[12.5px] leading-relaxed text-foreground"
                  >
                    {message.content}
                  </div>
                </div>
              );
            }

            const isLastAssistant =
              isStreaming && index === messages.length - 1;
            const actions = parseMarlineActions(message.content);
            const visibleText = getVisibleMarlineText(message.content);
            const draftingBlock = isMarlineBlockOpen(message.content);
            const hasUnparsedBlock =
              message.content.includes("```chameleon:") && actions.length === 0;
            const avatarSrc = getMarlineAvatar(
              message.content,
              isLastAssistant && !visibleText
            );

            return (
              <div key={message.id} className="space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-primary/20 bg-primary/10">
                    <Image
                      src={avatarSrc}
                      alt=""
                      width={24}
                      height={24}
                      className="h-full w-full object-contain"
                      aria-hidden="true"
                    />
                  </span>
                  Marline
                </div>

                {visibleText ? (
                  <div dir="auto">
                    <MarlineMarkdownRenderer
                      content={visibleText}
                      className="ide-marline-markdown"
                    />
                  </div>
                ) : null}

                {!isLastAssistant &&
                actions.length === 0 &&
                (!visibleText || hasUnparsedBlock) ? (
                  <div className="flex items-start gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      {draftingBlock
                        ? "Marline's reply was cut off before the change was complete. Nothing was applied — ask again in a smaller step."
                        : hasUnparsedBlock
                          ? "Marline's proposed change could not be read, so nothing was applied. Please try again."
                          : "Marline didn't return a readable reply. Please try again."}
                    </span>
                  </div>
                ) : null}

                {isLastAssistant && !visibleText && actions.length === 0 ? (
                  <TypingIndicator
                    label={
                      draftingBlock ? "Writing code changes…" : "Thinking…"
                    }
                  />
                ) : null}

                {isLastAssistant && visibleText && draftingBlock ? (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/[0.07] px-2.5 py-1 text-[10.5px] font-medium text-primary">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Drafting code changes…
                  </div>
                ) : null}

                {actions.length > 0 ? (
                  <MarlineActionList
                    messageId={message.id}
                    actions={actions}
                    files={files}
                    status={statuses[message.id] ?? "pending"}
                    errors={errorsByMessage[message.id] ?? []}
                    onApply={handleApply}
                    onUndo={handleUndo}
                    onDismiss={handleDismiss}
                  />
                ) : null}
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-border/60 bg-background/50 p-2.5">
        {composerError ? (
          <div
            role="alert"
            className="mb-2 flex items-start gap-1.5 rounded-xl border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-[11px] leading-relaxed text-destructive"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{composerError}</span>
            <button
              type="button"
              onClick={() => setComposerError(null)}
              aria-label="Dismiss error"
              className="shrink-0 rounded-full p-0.5 transition-colors hover:bg-destructive/10"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <div className="rounded-2xl border border-border/70 bg-card/90 shadow-sm transition-colors focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            rows={1}
            dir="auto"
            aria-label="Message Marline"
            className="ide-scrollbar block max-h-[132px] w-full resize-none bg-transparent px-3 pt-2.5 text-[12.5px] leading-relaxed text-foreground outline-none"
          />
          <div className="flex items-center justify-between gap-2 px-2 pb-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 ps-1 text-[10px] text-muted-foreground">
              <span
                className={cn(
                  "h-1.5 w-1.5 shrink-0 rounded-full",
                  isStreaming ? "animate-pulse bg-primary" : "bg-emerald-500"
                )}
                aria-hidden="true"
              />
              <span className="truncate">
                {isStreaming ? "Marline is working…" : "Agent ready · Enter to send"}
              </span>
            </span>
            {isStreaming ? (
              <button
                type="button"
                onClick={stopStreaming}
                title="Stop generating"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border/70 bg-background px-3 text-[11px] font-medium text-foreground transition-colors hover:border-destructive/40 hover:text-destructive"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void sendMessage()}
                disabled={!input.trim()}
                title="Send message (Enter)"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[11.5px] font-semibold text-primary-foreground transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <SendHorizontal
                  className="ide-marline-send-icon h-3.5 w-3.5"
                  aria-hidden="true"
                />
                Send
              </button>
            )}
          </div>
        </div>
        <p className="mt-1.5 text-center text-[9.5px] leading-relaxed text-muted-foreground">
          Marline can make mistakes — review proposed changes before applying.
        </p>
      </div>
    </aside>
    </div>
  );
}
