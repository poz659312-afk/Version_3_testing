/* Chameleon stateful Python notebook kernel (Pyodide, runs inside a Web Worker). */

const PYODIDE_VERSION = "0.27.7";
const PYODIDE_CDN = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

// Route allowlisted remote requests through the same-origin IDE proxy so that
// Pyodide network calls never depend on external CORS or CSP allowances.
const IDE_PROXY_ALLOWED_HOSTS = new Set([
  "api.github.com",
  "github.com",
  "raw.githubusercontent.com",
  "gist.githubusercontent.com",
  "objects.githubusercontent.com",
  "codeload.github.com",
]);
const IDE_PROXY_ALLOWED_SUFFIXES = [".githubusercontent.com"];

function rewriteToIdeProxy(rawUrl) {
  try {
    const origin = self.location.origin;
    const url = new URL(String(rawUrl), origin);
    if (url.origin === origin) return null;
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    const allowed =
      IDE_PROXY_ALLOWED_HOSTS.has(host) ||
      IDE_PROXY_ALLOWED_SUFFIXES.some((suffix) => host.endsWith(suffix));
    if (!allowed) return null;
    return new URL(
      `/api/ide/fetch?url=${encodeURIComponent(url.href)}`,
      origin
    ).href;
  } catch {
    return null;
  }
}

(function installIdeNetworkProxy() {
  try {
    const nativeOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      let nextUrl = url;
      if (typeof url === "string" || url instanceof URL) {
        const rewritten = rewriteToIdeProxy(String(url));
        if (rewritten) nextUrl = rewritten;
      }
      return nativeOpen.call(this, method, nextUrl, ...rest);
    };
  } catch (error) {
    console.warn("Could not install IDE XHR proxy:", error);
  }

  try {
    if (typeof self.fetch === "function") {
      const nativeFetch = self.fetch.bind(self);
      self.fetch = function (input, init) {
        let nextInput = input;
        try {
          if (typeof input === "string" || input instanceof URL) {
            const rewritten = rewriteToIdeProxy(String(input));
            if (rewritten) nextInput = rewritten;
          } else if (
            input &&
            typeof input === "object" &&
            typeof input.url === "string"
          ) {
            const rewritten = rewriteToIdeProxy(input.url);
            if (rewritten) nextInput = new Request(rewritten, input);
          }
        } catch {
          // Fall through to the original request.
        }
        return nativeFetch(nextInput, init);
      };
    }
  } catch (error) {
    console.warn("Could not install IDE fetch proxy:", error);
  }
})();

const KERNEL_PYTHON_BOOTSTRAP = String.raw`
import ast
import base64
import builtins
import contextlib
import io
import json
import os
import sys
import time
import traceback
import warnings

os.environ.setdefault("MPLBACKEND", "Agg")

# Matplotlib logs an informational message while building its font cache on
# first import. It is not an error, so keep it out of captured stderr/outputs.
import logging as _chameleon_logging


class _ChameleonFontCacheFilter(_chameleon_logging.Filter):
    def filter(self, record):
        try:
            message = record.getMessage().lower()
        except Exception:
            return True
        return "building the font cache" not in message


_chameleon_font_cache_filter = _ChameleonFontCacheFilter()
for _chameleon_logger_name in ("matplotlib", "matplotlib.font_manager"):
    _chameleon_logging.getLogger(_chameleon_logger_name).addFilter(
        _chameleon_font_cache_filter
    )

# pillow-heif's native Emscripten wheel tries to spawn pthreads, which crashes
# this single-threaded Pyodide runtime. HEIC/HEIF downloads are converted to PNG
# by /api/ide/fetch, so register a harmless shim for notebooks that probe for it.
try:
    import types as _chameleon_types
    _pillow_heif_shim = _chameleon_types.ModuleType("pillow_heif")

    def _chameleon_register_heif_opener(*args, **kwargs):
        return None

    _pillow_heif_shim.register_heif_opener = _chameleon_register_heif_opener
    sys.modules.setdefault("pillow_heif", _pillow_heif_shim)
except Exception:
    pass

_CHAMELEON_MAX_STREAM = 100000
_CHAMELEON_MAX_HTML = 160000
_CHAMELEON_MAX_SVG = 200000
_CHAMELEON_MAX_IMAGE_BYTES = 900000

_chameleon_sessions = {}
_chameleon_events = None


def _chameleon_strip_font_cache_notice(value):
    if not value or "building the font cache" not in value:
        return value
    return "".join(
        line
        for line in value.splitlines(keepends=True)
        if "building the font cache" not in line.lower()
    )


class _ChameleonStream(io.TextIOBase):
    def __init__(self, name, limit):
        self.name = name
        self.limit = limit
        self.count = 0
        self.truncated = False

    def writable(self):
        return True

    def flush(self):
        return None

    def isatty(self):
        return False

    def write(self, value):
        if not isinstance(value, str):
            value = str(value)
        if not value:
            return 0
        if self.name == "stderr":
            value = _chameleon_strip_font_cache_notice(value)
            if not value:
                return 0
        if _chameleon_events is None:
            return len(value)
        remaining = self.limit - self.count
        if remaining <= 0:
            if not self.truncated:
                self.truncated = True
                _chameleon_events.append({
                    "output_type": "stream",
                    "name": self.name,
                    "text": "\n[Output truncated]\n",
                })
            return len(value)
        chunk = value[:remaining]
        self.count += len(chunk)
        _chameleon_events.append({
            "output_type": "stream",
            "name": self.name,
            "text": chunk,
        })
        if len(value) > remaining and not self.truncated:
            self.truncated = True
            _chameleon_events.append({
                "output_type": "stream",
                "name": self.name,
                "text": "\n[Output truncated]\n",
            })
        return len(value)


class _ChameleonHTML:
    def __init__(self, data):
        self.data = str(data)

    def _repr_html_(self):
        return self.data

    def __repr__(self):
        return self.data


class _ChameleonMarkdown:
    def __init__(self, data):
        self.data = str(data)

    def _repr_markdown_(self):
        return self.data

    def __repr__(self):
        return self.data


def _chameleon_display(*objects, **kwargs):
    if _chameleon_events is None:
        return
    for obj in objects:
        if obj is None:
            continue
        bundle = _chameleon_mime_bundle(obj)
        if bundle:
            _chameleon_events.append({
                "output_type": "display_data",
                "data": bundle,
                "metadata": {},
            })


def _chameleon_figure_png(fig):
    try:
        buffer = io.BytesIO()
        fig.savefig(buffer, format="png", bbox_inches="tight", dpi=100)
        raw = buffer.getvalue()
        if len(raw) > _CHAMELEON_MAX_IMAGE_BYTES:
            buffer = io.BytesIO()
            fig.savefig(buffer, format="png", bbox_inches="tight", dpi=70)
            raw = buffer.getvalue()
        if not raw or len(raw) > _CHAMELEON_MAX_IMAGE_BYTES:
            return None
        return base64.b64encode(raw).decode("ascii")
    except Exception:
        return None


def _chameleon_mime_bundle(obj):
    data = {}
    try:
        plain = repr(obj)
        if len(plain) > 20000:
            plain = plain[:20000] + "\n... [truncated]"
        data["text/plain"] = plain
    except Exception:
        pass

    figure_module = sys.modules.get("matplotlib.figure")
    figure_class = (
        getattr(figure_module, "Figure", None)
        if figure_module is not None
        else None
    )
    if figure_class is not None and isinstance(obj, figure_class):
        png = _chameleon_figure_png(obj)
        if png:
            data["image/png"] = png
        try:
            pyplot_module = sys.modules.get("matplotlib.pyplot")
            if pyplot_module is not None:
                pyplot_module.close(obj)
        except Exception:
            pass
        return data

    for method_name, mime, limit in (
        ("_repr_png_", "image/png", None),
        ("_repr_jpeg_", "image/jpeg", None),
        ("_repr_svg_", "image/svg+xml", _CHAMELEON_MAX_SVG),
        ("_repr_html_", "text/html", _CHAMELEON_MAX_HTML),
        ("_repr_markdown_", "text/markdown", _CHAMELEON_MAX_HTML),
    ):
        method = getattr(obj, method_name, None)
        if not callable(method):
            continue
        try:
            value = method()
        except Exception:
            continue
        if value is None:
            continue
        if mime in ("image/png", "image/jpeg"):
            if isinstance(value, (bytes, bytearray)):
                raw = bytes(value)
                if len(raw) <= _CHAMELEON_MAX_IMAGE_BYTES:
                    data[mime] = base64.b64encode(raw).decode("ascii")
            elif isinstance(value, str):
                if len(value) <= _CHAMELEON_MAX_IMAGE_BYTES * 2:
                    data[mime] = value
        else:
            text = str(value)
            if limit is not None and len(text) > limit:
                text = text[:limit] + "\n<!-- output truncated -->"
            data[mime] = text

    method = getattr(obj, "_repr_json_", None)
    if callable(method):
        try:
            value = method()
            if value is not None:
                data["application/json"] = value if isinstance(value, (dict, list)) else str(value)
        except Exception:
            pass

    return data if data else None


def _chameleon_capture_figures(events):
    plt = sys.modules.get("matplotlib.pyplot")
    if plt is None:
        return
    try:
        fignums = list(plt.get_fignums())
    except Exception:
        return
    if not fignums:
        return
    for number in fignums[:6]:
        try:
            fig = plt.figure(number)
            png = _chameleon_figure_png(fig)
            if png:
                events.append({
                    "output_type": "display_data",
                    "data": {"image/png": png, "text/plain": "<Figure>"},
                    "metadata": {},
                })
            else:
                events.append({
                    "output_type": "stream",
                    "name": "stderr",
                    "text": "[Figure omitted: output is too large]\n",
                })
        except Exception:
            continue
    try:
        plt.close("all")
    except Exception:
        pass


def _chameleon_merge_outputs(events):
    merged = []
    for event in events:
        if (
            event.get("output_type") == "stream"
            and merged
            and merged[-1].get("output_type") == "stream"
            and merged[-1].get("name") == event.get("name")
        ):
            merged[-1]["text"] += event.get("text", "")
        else:
            merged.append(dict(event))
    return merged


def _chameleon_execute(session_id, source, filename, stdin_text):
    global _chameleon_events
    started = time.perf_counter()
    session = _chameleon_sessions.get(session_id)
    if session is None:
        session = {
            "__name__": "__main__",
            "__builtins__": builtins,
        }
        _chameleon_sessions[session_id] = session
    session.setdefault("display", _chameleon_display)
    session.setdefault("HTML", _ChameleonHTML)
    session.setdefault("Markdown", _ChameleonMarkdown)

    events = []
    _chameleon_events = events
    stdout = _ChameleonStream("stdout", _CHAMELEON_MAX_STREAM)
    stderr = _ChameleonStream("stderr", _CHAMELEON_MAX_STREAM)
    status = {"id": 3, "description": "Accepted"}
    old_stdin = sys.stdin
    sys.stdin = io.StringIO(stdin_text or "")
    plain_source = (source or "").replace("\r\n", "\n").replace("\r", "\n")

    try:
        tree = ast.parse(plain_source, filename=filename or "<cell>", mode="exec")
        last_expr = None
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last_expr = ast.Expression(body=tree.body.pop().value)
            ast.fix_missing_locations(last_expr)
        exec_code = compile(tree, filename or "<cell>", "exec")
        expr_code = (
            compile(last_expr, filename or "<cell>", "eval")
            if last_expr is not None
            else None
        )

        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            with warnings.catch_warnings():
                warnings.filterwarnings(
                    "ignore", message="FigureCanvasAgg is non-interactive.*"
                )
                exec(exec_code, session, session)
                if expr_code is not None:
                    value = eval(expr_code, session, session)
                    if value is not None:
                        bundle = _chameleon_mime_bundle(value)
                        if bundle:
                            events.append({
                                "output_type": "execute_result",
                                "data": bundle,
                                "metadata": {},
                            })
    except SyntaxError as exc:
        status = {"id": 6, "description": "Compilation Error"}
        formatted = "".join(traceback.format_exception_only(type(exc), exc))
        events.append({
            "output_type": "error",
            "ename": type(exc).__name__,
            "evalue": str(exc),
            "traceback": [formatted],
        })
    except BaseException as exc:
        if isinstance(exc, SystemExit) and exc.code in (None, 0):
            status = {"id": 3, "description": "Accepted"}
        else:
            status = {"id": 4, "description": "Runtime Error"}
            tail = exc.__traceback__.tb_next if exc.__traceback__ else None
            formatted = "".join(traceback.format_exception(type(exc), exc, tail))
            events.append({
                "output_type": "error",
                "ename": type(exc).__name__,
                "evalue": str(exc),
                "traceback": [formatted],
            })
    finally:
        try:
            _chameleon_capture_figures(events)
        except Exception:
            pass
        sys.stdin = old_stdin
        _chameleon_events = None

    elapsed = time.perf_counter() - started
    return json.dumps({
        "outputs": _chameleon_merge_outputs(events),
        "status": status,
        "time": "%.3f" % elapsed,
    })


def _chameleon_import_names(source):
    names = set()
    try:
        tree = ast.parse(source or "")
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    root = alias.name.split(".")[0]
                    if root:
                        names.add(root)
            elif isinstance(node, ast.ImportFrom):
                if node.level == 0 and node.module:
                    root = node.module.split(".")[0]
                    if root:
                        names.add(root)
    except Exception:
        pass
    return json.dumps(sorted(names))


def _chameleon_has_module(name):
    try:
        import importlib.util
        return importlib.util.find_spec(name) is not None
    except Exception:
        return False


async def _chameleon_install_packages_json(names_json, deps=True):
    import micropip
    names = json.loads(names_json)
    if isinstance(names, str):
        names = [names]
    names = [
        name
        for name in names
        if not str(name).lower().replace("_", "-").startswith("pillow-heif")
    ]
    if not names:
        return True
    await micropip.install(list(names), deps=bool(deps))
    return True


def _chameleon_reset_session(session_id):
    _chameleon_sessions.pop(session_id, None)
    try:
        import gc
        gc.collect()
    except Exception:
        pass
    return True
`;

// Pure-Python packages (or packages with Pyodide-friendly wheels) that can be
// installed on demand through micropip when they are not bundled in Pyodide.
const PYPI_FALLBACK_PACKAGES = {
  seaborn: "seaborn",
  plotly: "plotly",
  openpyxl: "openpyxl",
  ipywidgets: "ipywidgets",
  tqdm: "tqdm",
  imageio: "imageio",
  pygments: "pygments",
  markdown: "Markdown",
  docx: "python-docx",
  pptx: "python-pptx",
  qrcode: "qrcode",
  faker: "Faker",
  emoji: "emoji",
  rich: "rich",
  tabulate: "tabulate",
  pydantic: "pydantic",
  dateparser: "dateparser",
  babel: "Babel",
  pytz: "pytz",
  nltk: "nltk",
  textblob: "textblob",
  reportlab: "reportlab",
};

let pyodide = null;
let initialized = false;
let initPromise = null;
let micropipPromise = null;
let operationQueue = Promise.resolve();
const verifiedPythonModules = new Set();
const installedFallbackModules = new Set();
const failedFallbackPackages = new Set();
const processedImportSources = new Set();

function post(message) {
  self.postMessage(message);
}

function errorMessage(error) {
  if (error && typeof error.message === "string") return error.message;
  return String(error);
}

const IMPORT_STATEMENT_PATTERN =
  /(?:^|[;\n])\s*(?:import\s+[A-Za-z_]|from\s+[A-Za-z_.][\w.]*\s+import\b)/;

function stripPythonStringsAndComments(source) {
  return String(source || "")
    .replace(/("""|''')[\s\S]*?\1/g, " ")
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, " ")
    .replace(/#[^\n]*/g, " ");
}

function hasImportStatements(source) {
  return IMPORT_STATEMENT_PATTERN.test(stripPythonStringsAndComments(source));
}

function extractImportRoots(source) {
  const cleaned = stripPythonStringsAndComments(source);
  const roots = new Set();
  const fromPattern =
    /(?:^|[;\n])\s*from\s+([A-Za-z_][\w.]*)\s+import\b/g;
  let match;
  while ((match = fromPattern.exec(cleaned)) !== null) {
    const root = match[1].split(".")[0];
    if (root) roots.add(root);
  }
  const importPattern = /(?:^|[;\n])\s*import\s+([^\n;]+)/g;
  while ((match = importPattern.exec(cleaned)) !== null) {
    for (const part of match[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/)[0].trim();
      if (!name || name.startsWith("(")) continue;
      const root = name.split(".")[0];
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(root)) roots.add(root);
    }
  }
  return Array.from(roots);
}

function rememberProcessedImportSource(source) {
  if (processedImportSources.size >= 500) processedImportSources.clear();
  processedImportSources.add(source);
}

function hasPythonModule(name) {
  if (verifiedPythonModules.has(name)) return true;
  try {
    const fn = pyodide.globals.get("_chameleon_has_module");
    try {
      const available = Boolean(fn(name));
      if (available) verifiedPythonModules.add(name);
      return available;
    } finally {
      if (fn && typeof fn.destroy === "function") fn.destroy();
    }
  } catch (error) {
    return false;
  }
}

function ensureMicropip() {
  if (!micropipPromise) {
    micropipPromise = pyodide.loadPackage("micropip").catch((error) => {
      micropipPromise = null;
      throw error;
    });
  }
  return micropipPromise;
}

async function installPackagesWithMicropip(names) {
  await ensureMicropip();
  const fn = pyodide.globals.get("_chameleon_install_packages_json");
  try {
    await fn(JSON.stringify(names), true);
  } finally {
    if (fn && typeof fn.destroy === "function") fn.destroy();
  }
}

function preprocessNotebookCode(source) {
  const lines = String(source || "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  const keptLines = [];
  const pipPackages = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("%matplotlib")) continue;

    const pipMatch =
      /^(?:!\s*(?:pip3?|python\s+-m\s+pip)|%(?:pip|conda))\s+install\s+(.+)$/i.exec(
        trimmed
      );
    if (!pipMatch) {
      keptLines.push(line);
      continue;
    }

    const tokens = pipMatch[1]
      .split(/\s+/)
      .map((token) => token.replace(/^["']|["']$/g, ""))
      .filter(Boolean);
    for (const token of tokens) {
      if (token.startsWith("-")) continue;
      if (/[;&|<>]/.test(token)) continue;
      const packageName = token.toLowerCase().replace(/_/g, "-").split(/[<>=!~]/)[0];
      if (packageName === "pyodide-http") continue;
      if (!pipPackages.includes(token)) pipPackages.push(token);
    }
  }

  return { code: keptLines.join("\n"), pipPackages };
}

async function initializeKernel() {
  if (initialized && pyodide) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    post({ type: "phase", phase: "loading", message: "Starting Python runtime..." });

    if (typeof self.importScripts === "function") {
      self.importScripts(PYODIDE_CDN + "pyodide.js");
    }
    if (typeof self.loadPyodide !== "function") {
      throw new Error("Pyodide loader could not be loaded from the CDN.");
    }

    pyodide = await self.loadPyodide({ indexURL: PYODIDE_CDN });
    post({ type: "phase", phase: "loading", message: "Preparing Python kernel..." });

    await pyodide.runPythonAsync(KERNEL_PYTHON_BOOTSTRAP);

    try {
      const pyodideHttpWheel = new URL(
        "/ide-vendor/pyodide_http-0.2.2-py3-none-any.whl",
        self.location.origin
      ).href;
      await installPackagesWithMicropip([pyodideHttpWheel]);
      await pyodide.runPythonAsync(
        "import pyodide_http as _chameleon_pyodide_http\n_chameleon_pyodide_http.patch_all()"
      );
    } catch (error) {
      console.warn("Could not preload pyodide-http:", error);
    }

    initialized = true;
    post({ type: "ready" });
    post({ type: "phase", phase: "ready", message: "Python kernel ready" });
  })();

  try {
    await initPromise;
  } catch (error) {
    initialized = false;
    initPromise = null;
    throw error;
  }
}

async function handleRun(message) {
  await initializeKernel();
  const prepared = preprocessNotebookCode(
    typeof message.code === "string" ? message.code : ""
  );
  const code = prepared.code;
  const sessionId =
    typeof message.sessionId === "string" && message.sessionId
      ? message.sessionId
      : "default";
  const filename =
    typeof message.filename === "string" && message.filename
      ? message.filename
      : "<cell>";
  const stdin = typeof message.stdin === "string" ? message.stdin : "";

  if (prepared.pipPackages.length > 0) {
    post({
      type: "phase",
      phase: "installing",
      message: `Installing ${prepared.pipPackages.join(", ")}...`,
    });
    try {
      await installPackagesWithMicropip(prepared.pipPackages);
    } catch (error) {
      const detail = errorMessage(error);
      post({
        type: "result",
        id: message.id,
        result: {
          outputs: [
            {
              output_type: "error",
              ename: "PackageInstallError",
              evalue: detail,
              traceback: [
                `Could not install ${prepared.pipPackages.join(", ")}: ${detail}`,
              ],
            },
          ],
          status: { id: 4, description: "Runtime Error" },
          time: "0.000",
        },
      });
      post({ type: "phase", phase: "ready", message: "Python kernel ready" });
      return;
    }
  }

  if (hasImportStatements(code) && !processedImportSources.has(code)) {
    let scanSucceeded = true;
    let scanHadError = false;
    try {
      await pyodide.loadPackagesFromImports(code, {
        messageCallback: (text) =>
          post({
            type: "phase",
            phase: "installing",
            message: text || "Loading Python package...",
          }),
        errorCallback: (text) => {
          scanHadError = true;
          post({
            type: "phase",
            phase: "installing",
            message: text || "Package warning",
          });
        },
      });
    } catch (error) {
      // Unbundled imports are handled by the micropip fallback below or by
      // Python itself raising a helpful ModuleNotFoundError.
      scanSucceeded = false;
    }

    const importRoots = extractImportRoots(code);
    const fallbackPackages = [];
    const modulesByPackage = new Map();
    for (const moduleName of importRoots) {
      if (installedFallbackModules.has(moduleName)) continue;
      const packageName = PYPI_FALLBACK_PACKAGES[moduleName];
      if (!packageName || failedFallbackPackages.has(packageName)) continue;
      if (hasPythonModule(moduleName)) {
        installedFallbackModules.add(moduleName);
        continue;
      }
      if (!fallbackPackages.includes(packageName)) {
        fallbackPackages.push(packageName);
      }
      const members = modulesByPackage.get(packageName) || [];
      members.push(moduleName);
      modulesByPackage.set(packageName, members);
    }

    if (fallbackPackages.length > 0) {
      post({
        type: "phase",
        phase: "installing",
        message: `Installing ${fallbackPackages.join(", ")}...`,
      });
      try {
        await installPackagesWithMicropip(fallbackPackages);
        for (const modules of modulesByPackage.values()) {
          for (const moduleName of modules) {
            installedFallbackModules.add(moduleName);
          }
        }
      } catch (error) {
        for (const packageName of fallbackPackages) {
          failedFallbackPackages.add(packageName);
        }
        // Leave the original Python import error visible in the cell output.
      }
    }

    if (scanSucceeded && !scanHadError) rememberProcessedImportSource(code);
  }

  post({ type: "phase", phase: "running", message: "Running cell..." });
  let rawResult;
  const execute = pyodide.globals.get("_chameleon_execute");
  try {
    rawResult = execute(sessionId, code, filename, stdin);
  } catch (error) {
    const message = errorMessage(error);
    if (
      /thread constructor failed|Pyodide has suffered a fatal error|memory access out of bounds/i.test(
        message
      )
    ) {
      post({ type: "fatal", message });
      return;
    }
    throw error;
  } finally {
    if (execute && typeof execute.destroy === "function") {
      try {
        execute.destroy();
      } catch {
        // The Pyodide runtime may already be in a fatal state.
      }
    }
  }

  const result = JSON.parse(rawResult);
  post({ type: "result", id: message.id, result });
  post({ type: "phase", phase: "ready", message: "Python kernel ready" });
}

self.onmessage = (event) => {
  const message = event && event.data ? event.data : {};

  if (message.type === "init") {
    operationQueue = operationQueue
      .then(() => initializeKernel())
      .catch((error) => {
        post({ type: "fatal", message: errorMessage(error) });
      });
    return;
  }

  if (message.type !== "run") return;

  operationQueue = operationQueue.then(async () => {
    try {
      await handleRun(message);
    } catch (error) {
      post({
        type: "error",
        id: message.id,
        message: errorMessage(error),
      });
      post({ type: "phase", phase: "ready", message: "Python kernel ready" });
    }
  });
};
