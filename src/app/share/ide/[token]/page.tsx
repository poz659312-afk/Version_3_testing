import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerStudentSession } from "@/lib/auth-server";
import { isIdeUuid } from "@/lib/ide-cloud";
import "../../../ide/ide.css";
import SharedIdeView, { type SharedIdeFile } from "./SharedIdeView";

export const metadata: Metadata = {
  title: "Shared file · Chameleon IDE",
  description: "A read-only file shared from the Chameleon IDE.",
};

export const dynamic = "force-dynamic";

function parseTimestamp(value: unknown): number {
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function SharedNotFound() {
  return (
    <main className="ide-scroll-root relative flex min-h-[calc(100dvh-4rem)] w-full items-center justify-center overflow-hidden px-4 py-10 md:min-h-[calc(100dvh-5rem)]">
      <div
        aria-hidden="true"
        className="ide-workspace-grid pointer-events-none absolute inset-0 opacity-60"
      />
      <div className="relative w-full max-w-md rounded-3xl border border-border/60 bg-card/90 p-7 text-center shadow-2xl shadow-black/5 backdrop-blur-md">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-destructive/25 bg-destructive/10 text-destructive">
          <span className="text-lg font-semibold">!</span>
        </div>
        <h1 className="mt-4 text-lg font-semibold text-foreground">
          Shared file not found
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          This link is invalid, the file was deleted, or sharing was turned off by
          its owner.
        </p>
        <a
          href="/ide"
          className="mt-5 inline-flex h-9 items-center justify-center rounded-full border border-border/60 bg-background/60 px-4 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10"
        >
          Go to Chameleon IDE
        </a>
      </div>
    </main>
  );
}

export default async function SharedIdePage({
  params,
}: {
  params: { token: string };
}) {
  const token = params.token?.toLowerCase();
  if (!isIdeUuid(token)) return <SharedNotFound />;

  let sharedFile: SharedIdeFile | null = null;

  try {
    const supabaseAdmin = createAdminClient();
    const { data, error } = await supabaseAdmin.rpc(
      "get_shared_ide_file",
      { p_token: token }
    );

    if (!error) {
      const row = Array.isArray(data) ? data[0] : null;
      if (row) {
        sharedFile = {
          name: typeof row.name === "string" ? row.name : "shared-file.txt",
          content: typeof row.content === "string" ? row.content : "",
          stdin: typeof row.stdin === "string" ? row.stdin : "",
          createdAt: parseTimestamp(row.created_at),
          updatedAt: parseTimestamp(row.updated_at),
        };
      }
    }
  } catch (error) {
    console.error("Shared IDE page lookup failed:", error);
  }

  if (!sharedFile) return <SharedNotFound />;

  const session = await getServerStudentSession();

  return (
    <SharedIdeView
      file={sharedFile}
      token={token}
      canCopy={Boolean(session?.auth_id)}
    />
  );
}
