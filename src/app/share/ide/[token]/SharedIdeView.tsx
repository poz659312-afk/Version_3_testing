"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Code2,
  Copy,
  Download,
  FileCode2,
  Link2,
  Loader2,
  Lock,
  LogIn,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { detectIdeFileType } from "@/lib/ide-languages";
import { parseNotebookContent } from "@/lib/ide-notebook";
import { normalizeIdeMarkdownMath } from "@/lib/ide-markdown";
import CodeEditor from "@/app/ide/CodeEditor";
import IdeFileIcon from "@/app/ide/IdeFileIcon";
import { IdeSettingsProvider } from "@/app/ide/ide-settings";
import {
  MARKDOWN_LINK_COMPONENT,
  NotebookRichHtml,
  NotebookRichMarkdown,
  renderNotebookOutputs,
} from "@/app/ide/NotebookEditor";

export interface SharedIdeFile {
  name: string;
  content: string;
  stdin: string;
  createdAt: number;
  updatedAt: number;
}

function formatDateTime(value: number): string {
  try {
    return new Date(value).toLocaleString([], {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SharedIdeView({
  file,
  token,
  canCopy,
}: {
  file: SharedIdeFile;
  token: string;
  canCopy: boolean;
}) {
  const router = useRouter();
  const [copyBusy, setCopyBusy] = useState(false);
  const [copiedToWorkspace, setCopiedToWorkspace] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedRaw, setCopiedRaw] = useState(false);

  const fileType = useMemo(() => detectIdeFileType(file.name), [file.name]);
  const notebook = useMemo(
    () =>
      fileType.kind === "jupyter" ? parseNotebookContent(file.content) : null,
    [file.content, fileType.kind]
  );
  const contentBytes = useMemo(
    () => new TextEncoder().encode(file.content).length,
    [file.content]
  );
  const signInHref = `/auth/signin?next=${encodeURIComponent(
    `/share/ide/${token}`
  )}`;

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
      toast.success("Share link copied.");
    } catch {
      toast.error("Clipboard access was blocked by the browser.");
    }
  }

  async function handleCopyRaw() {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedRaw(true);
      window.setTimeout(() => setCopiedRaw(false), 1800);
      toast.success("File contents copied.");
    } catch {
      toast.error("Clipboard access was blocked by the browser.");
    }
  }

  function handleDownload() {
    const blob = new Blob([file.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = file.name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleCopyToWorkspace() {
    if (copyBusy || copiedToWorkspace) return;
    setCopyBusy(true);
    try {
      const response = await fetch(`/api/ide/share/${token}/copy`, {
        method: "POST",
        headers: { Accept: "application/json" },
      });
      if (response.status === 401) {
        router.push(signInHref);
        return;
      }
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.file) {
        toast.error(data?.error || "Couldn't copy this file. Try again.");
        return;
      }
      setCopiedToWorkspace(true);
      toast.success(`Copied to your workspace as ${data.file.name}.`);
    } catch (error) {
      console.error("Shared file copy failed:", error);
      toast.error("Network error while copying this file. Try again.");
    } finally {
      setCopyBusy(false);
    }
  }

  return (
    <IdeSettingsProvider>
      <main
      className="ide-scroll-root relative min-h-[calc(100dvh-4rem)] w-full overflow-hidden md:min-h-[calc(100dvh-5rem)]"
      data-lenis-prevent
    >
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

      <div className="relative mx-auto w-full max-w-[1240px] px-3 py-4 md:px-6 md:py-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/ide"
            className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/70 px-3 py-1.5 text-[11px] font-medium text-muted-foreground backdrop-blur-sm transition-colors hover:border-primary/35 hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to IDE
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-[11px] font-semibold text-primary">
            <Lock className="h-3 w-3" />
            View only
          </span>
        </div>

        <section className="overflow-hidden rounded-[26px] border border-border/60 bg-card/85 shadow-2xl shadow-black/5 backdrop-blur-md">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-background/25 px-3 py-3 md:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <IdeFileIcon filename={file.name} size="md" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-sm font-semibold text-foreground">
                    {file.name}
                  </h1>
                  <span className="hidden shrink-0 rounded-full border border-border/60 bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline-flex">
                    {fileType.label}
                  </span>
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Share2 className="h-3 w-3" />
                    Shared from Chameleon IDE
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Updated {formatDateTime(file.updatedAt)}
                  </span>
                  <span>{formatBytes(contentBytes)}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-full px-3 text-[11px]"
                onClick={() => void handleCopyLink()}
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                Copy link
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full"
                onClick={() => void handleCopyRaw()}
                title="Copy raw contents"
                aria-label="Copy raw contents"
              >
                {copiedRaw ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full"
                onClick={handleDownload}
                title="Download file"
                aria-label="Download file"
              >
                <Download className="h-3.5 w-3.5" />
              </Button>
              <div className="mx-0.5 hidden h-5 w-px bg-border/70 sm:block" />
              {canCopy ? (
                copiedToWorkspace ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 rounded-full px-3 text-[11px]"
                    onClick={() => router.push("/ide")}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Open my workspace
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 rounded-full px-3 text-[11px]"
                    onClick={() => void handleCopyToWorkspace()}
                    disabled={copyBusy}
                  >
                    {copyBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copyBusy ? "Copying…" : "Copy to my workspace"}
                  </Button>
                )
              ) : (
                <Link
                  href={signInHref}
                  className={cn(
                    buttonVariants({ size: "sm" }),
                    "h-8 rounded-full px-3 text-[11px]"
                  )}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign in to copy
                </Link>
              )}
            </div>
          </header>

          {fileType.kind === "jupyter" ? (
            notebook ? (
              <div className="bg-background/30">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-background/30 px-3 py-2 md:px-4">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      Notebook preview
                    </span>
                    <span className="rounded-full border border-border/50 bg-background/60 px-2 py-0.5 text-[10px] text-muted-foreground">
                      {notebook.cells.length}{" "}
                      {notebook.cells.length === 1 ? "cell" : "cells"}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                    <Lock className="h-3 w-3" />
                    Read-only
                  </span>
                </div>

                <div className="ide-notebook-editor max-h-[72vh] space-y-2 overflow-y-auto p-2.5 md:p-3">
                  {notebook.cells.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border/70 bg-background/30 p-7 text-center text-xs text-muted-foreground">
                      This notebook has no cells.
                    </div>
                  ) : (
                    notebook.cells.map((cell, index) => {
                      const outputs =
                        cell.cell_type === "code"
                          ? renderNotebookOutputs(cell.outputs)
                          : [];

                      return (
                        <article
                          key={cell.id ?? index}
                          className="overflow-hidden rounded-2xl border border-border/60 bg-card/70"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-muted/20 px-3 py-1.5">
                            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                              {cell.cell_type === "code" ? (
                                <Code2 className="h-3 w-3" />
                              ) : (
                                <FileCode2 className="h-3 w-3" />
                              )}
                              {cell.cell_type === "code"
                                ? `Code cell ${index + 1}`
                                : cell.cell_type === "markdown"
                                  ? `Markdown cell ${index + 1}`
                                  : `Raw cell ${index + 1}`}
                            </div>
                            {cell.cell_type === "code" &&
                            typeof cell.execution_count === "number" ? (
                              <span className="font-mono text-[10px] text-muted-foreground">
                                [{cell.execution_count}]
                              </span>
                            ) : null}
                          </div>

                          {cell.cell_type === "markdown" ? (
                            <div className="ide-markdown px-3 py-2.5">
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
                            <pre className="ide-scrollbar overflow-x-auto whitespace-pre-wrap break-words px-3 py-2.5 font-mono text-[13px] leading-relaxed text-foreground">
                              {cell.source || " "}
                            </pre>
                          )}

                          {cell.cell_type === "code" && outputs.length > 0 ? (
                            <div className="space-y-2 border-t border-border/50 px-3 pb-3 pt-2.5">
                              {outputs.map((output) => {
                                const isError =
                                  output.kind === "error" ||
                                  output.kind === "stderr";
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
                                      <NotebookRichHtml
                                        html={output.html ?? ""}
                                      />
                                    ) : output.kind === "image" &&
                                      output.imageSrc ? (
                                      <div className="ide-rich-image-wrap">
                                        <img
                                          src={output.imageSrc}
                                          alt="Notebook cell output"
                                          loading="lazy"
                                        />
                                      </div>
                                    ) : output.kind === "markdown" ? (
                                      <NotebookRichMarkdown
                                        text={output.text}
                                      />
                                    ) : (
                                      <pre
                                        className={cn(
                                          "ide-scrollbar max-h-[320px] overflow-auto whitespace-pre-wrap break-words px-3 py-2.5 font-mono text-xs leading-relaxed",
                                          isError
                                            ? "text-destructive"
                                            : "text-foreground"
                                        )}
                                      >
                                        {output.text}
                                      </pre>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : null}
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-background/30 p-3 md:p-4">
                <div className="mb-2 flex items-center gap-1.5 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[11px] text-muted-foreground">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  This notebook JSON couldn&apos;t be parsed, so it&apos;s shown
                  as raw text.
                </div>
                <pre className="ide-scrollbar max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-2xl border border-border/50 bg-background/50 p-3 font-mono text-xs leading-relaxed text-foreground">
                  {file.content}
                </pre>
              </div>
            )
          ) : fileType.kind === "markdown" ? (
            <div className="ide-scrollbar max-h-[min(72vh,760px)] min-h-[360px] overflow-auto overscroll-contain bg-background/30">
              {file.content.trim() ? (
                <div className="mx-auto w-full max-w-4xl px-3 py-5 md:px-6 md:py-7">
                  <NotebookRichMarkdown text={file.content} />
                </div>
              ) : (
                <div className="flex min-h-[360px] items-center justify-center p-6 text-center text-sm text-muted-foreground">
                  This Markdown file is empty.
                </div>
              )}
            </div>
          ) : (
            <div className="h-[min(72vh,760px)] min-h-[360px] bg-background/30">
              <div className="ide-code-surface h-full">
                <CodeEditor
                  language={fileType.runtime}
                  filename={file.name}
                  value={file.content}
                  onChange={() => undefined}
                  readOnly
                  height="100%"
                  placeholder="This file is empty."
                />
              </div>
            </div>
          )}

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-background/40 px-3 py-2 text-[11px] text-muted-foreground md:px-4">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3 w-3 text-primary" />
              Read-only link. Recipients can copy this file, but can&apos;t edit
              yours.
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FileCode2 className="h-3 w-3" />
              {fileType.label}
            </span>
          </footer>
        </section>
      </div>
      </main>
    </IdeSettingsProvider>
  );
}
