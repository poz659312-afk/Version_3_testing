export type NotebookKernelPhase =
  | "idle"
  | "loading"
  | "installing"
  | "ready"
  | "running"
  | "error";

export interface NotebookKernelState {
  phase: NotebookKernelPhase;
  message: string;
}

export interface NotebookKernelRunRequest {
  sessionId: string;
  code: string;
  filename?: string;
  stdin?: string;
}

export interface NotebookKernelRunResult {
  outputs: unknown[];
  status: { id?: number; description?: string } | null;
  time: string;
}

export class NotebookKernelStoppedError extends Error {
  constructor(message = "Execution stopped by user.") {
    super(message);
    this.name = "NotebookKernelStoppedError";
  }
}

export function isNotebookKernelStoppedError(value: unknown): boolean {
  return value instanceof Error && value.name === "NotebookKernelStoppedError";
}

interface PendingRequest {
  resolve: (result: NotebookKernelRunResult) => void;
  reject: (error: Error) => void;
}

type WorkerMessage =
  | { type: "phase"; phase?: string; message?: string }
  | { type: "ready" }
  | { type: "fatal"; message?: string }
  | { type: "error"; id?: number; message?: string }
  | { type: "result"; id?: number; result?: NotebookKernelRunResult };

function toError(value: unknown): Error {
  if (value instanceof Error) return value;
  if (value && typeof value === "object" && "message" in value) {
    const message = (value as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return new Error(message);
  }
  return new Error(String(value));
}

const KERNEL_WORKER_VERSION = "20261219-6";

class NotebookKernelClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private resolveReady: (() => void) | null = null;
  private rejectReady: ((error: Error) => void) | null = null;
  private state: NotebookKernelState = { phase: "idle", message: "" };
  private listeners = new Set<(state: NotebookKernelState) => void>();
  private pending = new Map<number, PendingRequest>();
  private queue: Promise<unknown> = Promise.resolve();
  private nextRequestId = 1;
  private generation = 0;

  getState(): NotebookKernelState {
    return this.state;
  }

  subscribe(listener: (state: NotebookKernelState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(next: Partial<NotebookKernelState>): void {
    const merged: NotebookKernelState = {
      phase: next.phase ?? this.state.phase,
      message: next.message ?? this.state.message,
    };
    if (
      merged.phase === this.state.phase &&
      merged.message === this.state.message
    ) {
      return;
    }
    this.state = merged;
    this.listeners.forEach((listener) => listener(this.state));
  }

  private createWorker(): void {
    if (this.worker) return;
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      throw new Error("Web Workers are not available in this browser.");
    }

    this.setState({ phase: "loading", message: "Starting Python runtime..." });
    const worker = new Worker(
      `/ide-python-worker.js?v=${KERNEL_WORKER_VERSION}`
    );
    this.worker = worker;
    this.readyPromise = new Promise<void>((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });
    this.readyPromise.catch(() => undefined);

    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      if (this.worker !== worker) return;
      this.handleMessage(event.data);
    };
    worker.onerror = (event: ErrorEvent) => {
      if (this.worker !== worker) return;
      this.handleFatal(event.message || "Python runtime crashed.");
    };
    worker.onmessageerror = () => {
      if (this.worker !== worker) return;
      this.handleFatal("Python runtime could not read a worker message.");
    };

    worker.postMessage({ type: "init" });
  }

  private handleMessage(message: WorkerMessage): void {
    if (!message || typeof message !== "object") return;

    if (message.type === "phase") {
      const validPhases: NotebookKernelPhase[] = [
        "idle",
        "loading",
        "installing",
        "ready",
        "running",
        "error",
      ];
      const phase = validPhases.includes(message.phase as NotebookKernelPhase)
        ? (message.phase as NotebookKernelPhase)
        : this.state.phase;
      if (phase === "ready" && this.state.phase === "running") return;
      this.setState({
        phase,
        message:
          typeof message.message === "string" && message.message
            ? message.message
            : this.state.message,
      });
      return;
    }

    if (message.type === "ready") {
      this.setState({ phase: "ready", message: "Python kernel ready" });
      const resolve = this.resolveReady;
      this.resolveReady = null;
      this.rejectReady = null;
      resolve?.();
      return;
    }

    if (message.type === "fatal") {
      this.handleFatal(message.message || "Failed to start Python runtime.");
      return;
    }

    if (message.type === "error") {
      if (typeof message.id === "number" && this.pending.has(message.id)) {
        const request = this.pending.get(message.id);
        this.pending.delete(message.id);
        request?.reject(toError(message.message || "Python execution failed."));
      } else {
        this.handleFatal(message.message || "Python runtime error.");
      }
      return;
    }

    if (message.type === "result" && typeof message.id === "number") {
      const request = this.pending.get(message.id);
      if (!request) return;
      this.pending.delete(message.id);
      const result = message.result ?? {
        outputs: [],
        status: { id: 3, description: "Accepted" },
        time: "0.000",
      };
      request.resolve({
        outputs: Array.isArray(result.outputs) ? result.outputs : [],
        status: result.status ?? null,
        time: typeof result.time === "string" ? result.time : "0.000",
      });
    }
  }

  private handleFatal(message: string): void {
    const error = new Error(message);
    this.setState({ phase: "error", message });
    const rejectReady = this.rejectReady;
    this.resolveReady = null;
    this.rejectReady = null;
    this.readyPromise = null;
    rejectReady?.(error);

    for (const [id, request] of this.pending) {
      request.reject(error);
      this.pending.delete(id);
    }

    this.worker?.terminate();
    this.worker = null;
    this.queue = Promise.resolve();
  }

  warmUp(): Promise<void> {
    try {
      this.createWorker();
    } catch (error) {
      this.handleFatal(toError(error).message);
      return Promise.reject(error);
    }
    return this.readyPromise ?? Promise.resolve();
  }

  run(request: NotebookKernelRunRequest): Promise<NotebookKernelRunResult> {
    const generation = this.generation;
    const task = this.queue.then(() => {
      if (generation !== this.generation) {
        throw new NotebookKernelStoppedError();
      }
      return this.executeRequest(request);
    });
    this.queue = task.catch(() => undefined);
    return task;
  }

  private async executeRequest(
    request: NotebookKernelRunRequest
  ): Promise<NotebookKernelRunResult> {
    await this.warmUp();
    const worker = this.worker;
    if (!worker) throw new Error("Python runtime is not available.");

    const id = this.nextRequestId;
    this.nextRequestId += 1;
    this.setState({ phase: "running", message: "Running cell..." });

    try {
      return await new Promise<NotebookKernelRunResult>((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        worker.postMessage({
          type: "run",
          id,
          sessionId: request.sessionId || "default",
          code: request.code ?? "",
          filename: request.filename || "<cell>",
          stdin: request.stdin ?? "",
        });
      });
    } finally {
      if (
        this.pending.size === 0 &&
        this.worker === worker &&
        this.state.phase !== "error"
      ) {
        this.setState({ phase: "ready", message: "Python kernel ready" });
      }
    }
  }

  async restart(): Promise<void> {
    this.dispose();
    return this.warmUp();
  }

  private teardown(error: Error): void {
    this.generation += 1;
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.onmessageerror = null;
      this.worker.terminate();
      this.worker = null;
    }
    const rejectReady = this.rejectReady;
    this.resolveReady = null;
    this.rejectReady = null;
    this.readyPromise = null;
    rejectReady?.(error);
    for (const [id, request] of this.pending) {
      request.reject(error);
      this.pending.delete(id);
    }
    this.queue = Promise.resolve();
    this.setState({ phase: "idle", message: "" });
  }

  stop(): void {
    this.teardown(new NotebookKernelStoppedError());
    // Bring up a fresh, lightweight runtime in the background so the next run
    // does not pay the startup cost again.
    void this.warmUp().catch(() => undefined);
  }

  dispose(): void {
    this.teardown(new Error("Python runtime was restarted."));
  }
}

let sharedKernel: NotebookKernelClient | null = null;

export function getNotebookKernel(): NotebookKernelClient {
  if (!sharedKernel) sharedKernel = new NotebookKernelClient();
  return sharedKernel;
}

export type { NotebookKernelClient };
