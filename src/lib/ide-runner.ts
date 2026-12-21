import { IDE_LANGUAGES, type IdeLanguageId } from "./ide-languages";

export const JUDGE0_BASE_URL = (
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

export interface Judge0Status {
  id?: number;
  description?: string;
}

export interface Judge0Submission {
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

export function getJudge0Headers(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  if (JUDGE0_API_KEY) {
    headers["X-Auth-Token"] = JUDGE0_API_KEY;
  }

  return headers;
}

export async function fetchJudge0Json(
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

function findJavaMainClassName(source: string): string | null {
  const declarationRegex =
    /\b(?:public\s+)?(?:(?:final|abstract|strictfp)\s+)*class\s+([A-Za-z_$][\w$]*)/g;
  const declarations = [...source.matchAll(declarationRegex)];
  if (declarations.length === 0) return null;

  const withMain = declarations.find((match) => {
    const start = (match.index ?? 0) + match[0].length;
    const next = declarations.find(
      (other) => (other.index ?? 0) > (match.index ?? 0)
    );
    const body = source.slice(start, next ? next.index : undefined);
    return /\bstatic\s+void\s+main\s*\(/.test(body);
  });

  const chosen =
    withMain ??
    declarations.find((match) => /\bpublic\b/.test(match[0])) ??
    declarations[0];

  return chosen?.[1] ?? null;
}

export function normalizeJavaSource(source: string): string {
  const className = findJavaMainClassName(source);
  if (!className || className === "Main") return source;
  if (/\bclass\s+Main\b/.test(source)) return source;

  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return source.replace(new RegExp(`\\b${escaped}\\b`, "g"), "Main");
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

export async function executeIdeCode(
  language: IdeLanguageId,
  sourceCode: string,
  stdin: string,
  signal: AbortSignal
): Promise<Judge0Submission> {
  const preparedSource =
    language === "java" ? normalizeJavaSource(sourceCode) : sourceCode;

  const judge0Configured = Boolean(
    process.env.JUDGE0_API_URL || process.env.JUDGE0_API_KEY
  );
  const providers: CodeRunnerProvider[] = judge0Configured
    ? [runOnJudge0, runOnPaiza]
    : [runOnPaiza, runOnJudge0];

  let lastError: unknown = null;

  for (const provider of providers) {
    try {
      return await provider(language, preparedSource, stdin, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      lastError = error;
      console.error("IDE runner provider failed:", provider.name, error);
    }
  }

  throw lastError ?? new Error("No code runner providers are available.");
}
