import { NextRequest, NextResponse } from "next/server";
import { deflateSync } from "node:zlib";
import {
  IDE_LANGUAGES,
  isIdeLanguage,
  type IdeLanguageId,
} from "@/lib/ide-languages";
import { getServerStudentSessionUncached } from "@/lib/auth-server";
import {
  checkRateLimit,
  RateLimitTier,
} from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_CODE_BYTES = 64 * 1024;
const MAX_STDIN_BYTES = 16 * 1024;
const MAX_OUTPUT_CHARS = 100_000;
const MAX_NOTEBOOK_CELLS = 100;
const NOTEBOOK_RESULT_MARKER = "__CHAMELEON_NOTEBOOK_RESULT__";
const JUDGE0_BASE_URL = (
  process.env.JUDGE0_API_URL || "https://ce.judge0.com"
).replace(/\/+$/, "");
const JUDGE0_API_KEY = process.env.JUDGE0_API_KEY;
const PAIZA_API_URL = (
  process.env.PAIZA_API_URL || "https://api.paiza.io"
).replace(/\/+$/, "");
const PAIZA_API_KEY = process.env.PAIZA_API_KEY || "guest";

const PAIZA_LANGUAGE_MAP: Record<IdeLanguageId, string> = {
  python: "python3",
  javascript: "javascript",
  java: "java",
  r: "r",
  cpp: "cpp",
};

interface Judge0Status {
  id?: number;
  description?: string;
}

interface Judge0Submission {
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  error?: string | null;
  status?: Judge0Status | null;
  time?: string | null;
  memory?: number | null;
  token?: string | null;
}

interface PaizaDetails {
  id?: string | null;
  status?: string | null;
  language?: string | null;
  build_stdout?: string | null;
  build_stderr?: string | null;
  build_exit_code?: string | number | null;
  build_time?: string | null;
  build_memory?: string | number | null;
  build_result?: string | null;
  stdout?: string | null;
  stderr?: string | null;
  exit_code?: string | number | null;
  time?: string | null;
  memory?: string | number | null;
  result?: string | null;
}

interface NotebookRunCellInput {
  index: number;
  code: string;
  visible: boolean;
}

interface NotebookCellRunResult {
  index: number;
  visible: boolean;
  stdout: string;
  stderr: string;
  time: string | null;
  status: Judge0Status | null;
}

function getJudge0Headers(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  if (JUDGE0_API_KEY) {
    headers["X-Auth-Token"] = JUDGE0_API_KEY;
  }

  return headers;
}

function capOutput(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.length <= MAX_OUTPUT_CHARS) return value;
  return `${value.slice(0, MAX_OUTPUT_CHARS)}\n\n[Output truncated]`;
}

function normalizeSubmission(submission: Judge0Submission) {
  return {
    stdout: capOutput(submission.stdout),
    stderr: capOutput(submission.stderr),
    compileOutput: capOutput(submission.compile_output),
    message: capOutput(submission.message),
    status: submission.status ?? null,
    time: submission.time ?? null,
    memory: submission.memory ?? null,
    token: submission.token ?? null,
  };
}

function buildNotebookRunnerSource(encodedPayload: string): string {
  return `import base64, contextlib, io, json, sys, time, traceback, zlib

_payload = json.loads(zlib.decompress(base64.b64decode("${encodedPayload}")).decode("utf-8"))
_cells = _payload.get("cells", [])
_stdin = _payload.get("stdin", "")
_results = []
_shared = {"__name__": "__main__"}
_original_stdout = sys.stdout
_original_stderr = sys.stderr
_original_stdin = sys.stdin
sys.stdin = io.StringIO(_stdin)

for _position, _cell in enumerate(_cells):
    _source = _cell.get("code", "")
    _stdout = io.StringIO()
    _stderr = io.StringIO()
    _started = time.perf_counter()
    _status = {"id": 3, "description": "Accepted"}
    try:
        _compiled = compile(_source, "<cell-%s>" % (_cell.get("index", _position) + 1), "exec")
        with contextlib.redirect_stdout(_stdout), contextlib.redirect_stderr(_stderr):
            exec(_compiled, _shared, _shared)
    except SyntaxError as _exc:
        _status = {"id": 6, "description": "Compilation Error"}
        _traceback_tail = _exc.__traceback__.tb_next if _exc.__traceback__ else None
        _stderr.write("".join(traceback.format_exception(type(_exc), _exc, _traceback_tail)))
    except SystemExit as _exc:
        if _exc.code not in (None, 0):
            _status = {"id": 4, "description": "Runtime Error"}
            _stderr.write("SystemExit: %s\\n" % _exc.code)
    except BaseException as _exc:
        _status = {"id": 4, "description": "Runtime Error"}
        _traceback_tail = _exc.__traceback__.tb_next if _exc.__traceback__ else None
        _stderr.write("".join(traceback.format_exception(type(_exc), _exc, _traceback_tail)))
    _elapsed = time.perf_counter() - _started
    _results.append({
        "index": _cell.get("index", _position),
        "visible": bool(_cell.get("visible", True)),
        "stdout": _stdout.getvalue(),
        "stderr": _stderr.getvalue(),
        "time": "%.3f" % _elapsed,
        "status": _status,
    })

sys.stdout = _original_stdout
sys.stderr = _original_stderr
sys.stdin = _original_stdin
_original_stdout.write("${NOTEBOOK_RESULT_MARKER}" + base64.b64encode(json.dumps({"cells": _results}).encode("utf-8")).decode("ascii") + "\\n")
_original_stdout.flush()
`;
}

function parseNotebookSubmissionStdout(
  stdout: string | null | undefined
): NotebookCellRunResult[] | null {
  if (!stdout) return null;
  const markerIndex = stdout.lastIndexOf(NOTEBOOK_RESULT_MARKER);
  if (markerIndex === -1) return null;

  const encoded = stdout
    .slice(markerIndex + NOTEBOOK_RESULT_MARKER.length)
    .trim()
    .split(/\s+/)[0];
  if (!encoded) return null;

  try {
    const decoded = Buffer.from(encoded, "base64").toString("utf8");
    const parsed = JSON.parse(decoded) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }

    const rawCells = (parsed as { cells?: unknown }).cells;
    if (!Array.isArray(rawCells)) return null;

    return rawCells.flatMap((candidate) => {
      if (!candidate || typeof candidate !== "object") return [];
      const raw = candidate as Record<string, unknown>;
      if (
        typeof raw.index !== "number" ||
        !Number.isInteger(raw.index) ||
        raw.index < 0
      ) {
        return [];
      }

      return [
        {
          index: raw.index,
          visible: raw.visible !== false,
          stdout: capOutput(typeof raw.stdout === "string" ? raw.stdout : "") ?? "",
          stderr: capOutput(typeof raw.stderr === "string" ? raw.stderr : "") ?? "",
          time: typeof raw.time === "string" ? raw.time : null,
          status:
            raw.status && typeof raw.status === "object"
              ? (raw.status as Judge0Status)
              : null,
        },
      ];
    });
  } catch {
    return null;
  }
}

async function fetchJudge0Json(
  url: string,
  init: RequestInit,
  signal: AbortSignal
): Promise<{ response: Response; data: Judge0Submission | null }> {
  const response = await fetch(url, {
    ...init,
    signal,
    cache: "no-store",
  });

  let data: Judge0Submission | null = null;
  try {
    data = (await response.json()) as Judge0Submission;
  } catch {
    data = null;
  }

  return { response, data };
}

async function runOnJudge0(
  language: IdeLanguageId,
  sourceCode: string,
  stdin: string,
  signal: AbortSignal
): Promise<Judge0Submission> {
  const submitUrl = `${JUDGE0_BASE_URL}/submissions?base64_encoded=false&wait=true`;
  const { response, data } = await fetchJudge0Json(
    submitUrl,
    {
      method: "POST",
      headers: getJudge0Headers(),
      body: JSON.stringify({
        language_id: IDE_LANGUAGES[language].judge0LanguageId,
        source_code: sourceCode,
        stdin,
        cpu_time_limit: 5,
        wall_time_limit: 10,
      }),
    },
    signal
  );

  if (!response.ok || !data) {
    const detail =
      data?.error || data?.message || response.statusText || "unknown error";
    throw new Error(`Judge0 submit failed (${response.status}): ${detail}`);
  }

  if (data.error) {
    throw new Error(`Judge0 rejected the submission: ${data.error}`);
  }

  let submission = data;

  for (let attempt = 0; attempt < 16; attempt++) {
    const statusId = submission.status?.id;
    if (!submission.token || (statusId !== 1 && statusId !== 2)) break;

    await new Promise((resolve) => setTimeout(resolve, 500));

    const poll = await fetchJudge0Json(
      `${JUDGE0_BASE_URL}/submissions/${encodeURIComponent(
        submission.token
      )}?base64_encoded=false`,
      {
        method: "GET",
        headers: getJudge0Headers(),
      },
      signal
    );

    if (!poll.response.ok || !poll.data) break;
    submission = poll.data;
  }

  if (submission.status?.id === 1 || submission.status?.id === 2) {
    throw new Error("Judge0 execution is still running after waiting.");
  }

  return submission;
}

function toPaizaSubmission(details: PaizaDetails): Judge0Submission {
  const buildExitCode =
    details.build_exit_code != null ? Number(details.build_exit_code) : 0;
  const runExitCode =
    details.exit_code != null ? Number(details.exit_code) : 0;
  const result = (details.result || "").toLowerCase();
  const isTimeout = details.status === "timeout" || result === "timeout";
  const isCompileError = Number.isFinite(buildExitCode) && buildExitCode !== 0;
  const isRuntimeError =
    !isTimeout &&
    !isCompileError &&
    (result === "failure" ||
      (Number.isFinite(runExitCode) && runExitCode !== 0));

  let status: Judge0Status;
  if (isTimeout) {
    status = { id: 5, description: "Time Limit Exceeded" };
  } else if (isCompileError) {
    status = { id: 6, description: "Compilation Error" };
  } else if (isRuntimeError) {
    status = { id: 11, description: "Runtime Error" };
  } else {
    status = { id: 3, description: "Accepted" };
  }

  const compileOutput = isCompileError
    ? [details.build_stderr, details.build_stdout]
        .filter(Boolean)
        .join("\n")
        .trim() || null
    : null;

  const memoryBytes =
    details.memory != null
      ? Number(details.memory)
      : details.build_memory != null
        ? Number(details.build_memory)
        : Number.NaN;

  return {
    stdout: details.stdout ?? null,
    stderr: details.stderr ?? null,
    compile_output: compileOutput,
    message: null,
    status,
    time: details.time ?? details.build_time ?? null,
    memory: Number.isFinite(memoryBytes)
      ? Math.round(memoryBytes / 1024)
      : null,
    token: details.id ?? null,
  };
}

async function runOnPaiza(
  language: IdeLanguageId,
  sourceCode: string,
  stdin: string,
  signal: AbortSignal
): Promise<Judge0Submission> {
  const createResponse = await fetch(`${PAIZA_API_URL}/runners/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      source_code: sourceCode,
      language: PAIZA_LANGUAGE_MAP[language],
      input: stdin,
      api_key: PAIZA_API_KEY,
    }),
    signal,
    cache: "no-store",
  });

  const created = (await createResponse.json().catch(() => null)) as {
    id?: string;
    status?: string;
    error?: string;
    message?: string;
  } | null;

  if (!createResponse.ok || !created?.id) {
    const detail =
      created?.error ||
      created?.message ||
      createResponse.statusText ||
      "unknown error";
    throw new Error(
      `Paiza create failed (${createResponse.status}): ${detail}`
    );
  }

  const deadline = Date.now() + 18_000;
  let details: PaizaDetails | null = null;

  while (Date.now() < deadline) {
    if (signal.aborted) {
      const abortError = new Error("Aborted");
      abortError.name = "AbortError";
      throw abortError;
    }

    const detailsUrl = `${PAIZA_API_URL}/runners/get_details?id=${encodeURIComponent(
      created.id
    )}&api_key=${encodeURIComponent(PAIZA_API_KEY)}`;
    const detailsResponse = await fetch(detailsUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
      cache: "no-store",
    });
    const payload = (await detailsResponse
      .json()
      .catch(() => null)) as PaizaDetails | null;

    if (!detailsResponse.ok || !payload) {
      throw new Error(`Paiza details failed (${detailsResponse.status})`);
    }

    if (
      payload.status === "completed" ||
      payload.status === "timeout" ||
      payload.result === "timeout" ||
      (payload.status && payload.status !== "running")
    ) {
      details = payload;
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, 700));
  }

  if (!details) {
    throw new Error("Paiza execution is still running after waiting.");
  }

  return toPaizaSubmission(details);
}

type CodeRunnerProvider = (
  language: IdeLanguageId,
  sourceCode: string,
  stdin: string,
  signal: AbortSignal
) => Promise<Judge0Submission>;

async function executeWithFallback(
  language: IdeLanguageId,
  sourceCode: string,
  stdin: string,
  signal: AbortSignal
): Promise<Judge0Submission> {
  const judge0Configured = Boolean(
    process.env.JUDGE0_API_URL || process.env.JUDGE0_API_KEY
  );
  const providers: CodeRunnerProvider[] = judge0Configured
    ? [runOnJudge0, runOnPaiza]
    : [runOnPaiza, runOnJudge0];

  let lastError: unknown = null;

  for (const provider of providers) {
    try {
      return await provider(language, sourceCode, stdin, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      lastError = error;
      console.error("IDE runner provider failed:", provider.name, error);
    }
  }

  throw lastError ?? new Error("No code runner providers are available.");
}

export async function POST(request: NextRequest) {
  const session = await getServerStudentSessionUncached();

  if (!session) {
    return NextResponse.json(
      { error: "Please sign in to run code." },
      { status: 401 }
    );
  }

  const rateLimit = checkRateLimit(`user:${session.auth_id}`, RateLimitTier.WRITE);

  if (!rateLimit.success) {
    const retryAfter = Math.max(
      1,
      Math.ceil(((rateLimit.blockUntil ?? rateLimit.reset) - Date.now()) / 1000)
    );

    return NextResponse.json(
      { error: "Too many code runs. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfter) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request." },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 }
    );
  }

  const input = body as Record<string, unknown>;

  if (!isIdeLanguage(input.language)) {
    return NextResponse.json(
      { error: "Unsupported programming language." },
      { status: 400 }
    );
  }

  if (typeof input.stdin !== "undefined" && typeof input.stdin !== "string") {
    return NextResponse.json(
      { error: "Standard input must be text." },
      { status: 400 }
    );
  }

  const stdin = typeof input.stdin === "string" ? input.stdin : "";
  const stdinBytes = new TextEncoder().encode(stdin).length;

  if (stdinBytes > MAX_STDIN_BYTES) {
    return NextResponse.json(
      { error: "Standard input is too large. Keep it under 16 KB." },
      { status: 413 }
    );
  }

  let code = "";
  let notebookCells: NotebookRunCellInput[] | null = null;
  const rawCells = Array.isArray(input.cells) ? input.cells : null;

  if (rawCells) {
    if (input.language !== "python") {
      return NextResponse.json(
        { error: "Notebook execution only supports Python." },
        { status: 400 }
      );
    }

    if (rawCells.length === 0 || rawCells.length > MAX_NOTEBOOK_CELLS) {
      return NextResponse.json(
        {
          error: `A notebook run must contain between 1 and ${MAX_NOTEBOOK_CELLS} cells.`,
        },
        { status: 400 }
      );
    }

    const parsedCells: NotebookRunCellInput[] = [];
    const seenIndexes = new Set<number>();

    for (const candidate of rawCells) {
      if (!candidate || typeof candidate !== "object") {
        return NextResponse.json(
          { error: "Each notebook cell must be an object." },
          { status: 400 }
        );
      }

      const raw = candidate as Record<string, unknown>;
      if (
        typeof raw.index !== "number" ||
        !Number.isInteger(raw.index) ||
        raw.index < 0 ||
        raw.index > 10_000
      ) {
        return NextResponse.json(
          { error: "Each notebook cell needs a valid index." },
          { status: 400 }
        );
      }

      if (typeof raw.code !== "string") {
        return NextResponse.json(
          { error: "Each notebook cell needs text source code." },
          { status: 400 }
        );
      }

      if (seenIndexes.has(raw.index)) {
        return NextResponse.json(
          { error: "Notebook cell indexes must be unique." },
          { status: 400 }
        );
      }

      seenIndexes.add(raw.index);
      parsedCells.push({
        index: raw.index,
        code: raw.code,
        visible: raw.visible !== false,
      });
    }

    const codeBytes = new TextEncoder().encode(
      parsedCells.map((cell) => cell.code).join("")
    ).length;
    if (codeBytes > MAX_CODE_BYTES) {
      return NextResponse.json(
        { error: "Notebook code is too large. Keep all cells under 64 KB." },
        { status: 413 }
      );
    }

    notebookCells = parsedCells;
  } else {
    if (typeof input.code !== "string" || !input.code.trim()) {
      return NextResponse.json(
        { error: "Code cannot be empty." },
        { status: 400 }
      );
    }

    code = input.code;
    const codeBytes = new TextEncoder().encode(code).length;
    if (codeBytes > MAX_CODE_BYTES) {
      return NextResponse.json(
        { error: "Code is too large. Keep it under 64 KB." },
        { status: 413 }
      );
    }
  }

  const language = IDE_LANGUAGES[input.language];
  let sourceCode = code;

  if (notebookCells) {
    const payload = JSON.stringify({ cells: notebookCells, stdin });
    const encodedPayload = deflateSync(Buffer.from(payload, "utf8")).toString(
      "base64"
    );
    sourceCode = buildNotebookRunnerSource(encodedPayload);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 24_000);

  try {
    if (!notebookCells) {
      const submission = await executeWithFallback(
        language.id,
        sourceCode,
        stdin,
        controller.signal
      );
      return NextResponse.json(normalizeSubmission(submission));
    }

    const submitUrl = `${JUDGE0_BASE_URL}/submissions?base64_encoded=false&wait=true`;
    const { response, data } = await fetchJudge0Json(
      submitUrl,
      {
        method: "POST",
        headers: getJudge0Headers(),
        body: JSON.stringify({
          language_id: language.judge0LanguageId,
          source_code: sourceCode,
          stdin,
          cpu_time_limit: 5,
          wall_time_limit: 10,
        }),
      },
      controller.signal
    );

    if (!response.ok || !data) {
      console.error("Judge0 submit failed:", response.status);
      return NextResponse.json(
        {
          error:
            response.status === 429
              ? "The code runner is busy right now. Please try again shortly."
              : "The code runner is temporarily unavailable.",
        },
        { status: response.status === 429 ? 503 : 502 }
      );
    }

    let submission = data;

    for (let attempt = 0; attempt < 16; attempt++) {
      const statusId = submission.status?.id;
      if (!submission.token || (statusId !== 1 && statusId !== 2)) break;

      await new Promise((resolve) => setTimeout(resolve, 500));

      const poll = await fetchJudge0Json(
        `${JUDGE0_BASE_URL}/submissions/${encodeURIComponent(
          submission.token
        )}?base64_encoded=false`,
        {
          method: "GET",
          headers: getJudge0Headers(),
        },
        controller.signal
      );

      if (!poll.response.ok || !poll.data) break;
      submission = poll.data;
    }

    if (submission.status?.id === 1 || submission.status?.id === 2) {
      return NextResponse.json(
        { error: "Execution is taking too long. Try a smaller input." },
        { status: 504 }
      );
    }

    if (notebookCells) {
      const parsedResults = parseNotebookSubmissionStdout(submission.stdout);
      if (!parsedResults) {
        return NextResponse.json({
          ...normalizeSubmission(submission),
          cells: [],
        });
      }

      return NextResponse.json({
        ...normalizeSubmission({
          ...submission,
          stdout: null,
          stderr: null,
          compile_output: null,
          message: null,
        }),
        cells: parsedResults,
      });
    }

    return NextResponse.json(normalizeSubmission(submission));
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return NextResponse.json(
        { error: "Execution timed out. Please try again." },
        { status: 504 }
      );
    }

    console.error("IDE execution error:", error);
    return NextResponse.json(
      {
        error:
          "The code runner is temporarily unavailable. Please try again shortly.",
      },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
