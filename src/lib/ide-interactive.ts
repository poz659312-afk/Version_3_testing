import type { IdeLanguageId } from "./ide-languages";

/**
 * Marker emitted by the interactive preludes when the running program tries to
 * read past the stdin lines the terminal has supplied so far. The client splits
 * stdout at this marker, shows everything before it, and waits for the next
 * line from the terminal input row before replaying the program.
 */
export const IDE_INPUT_SENTINEL = "__CHAMELEON_INPUT_REQUIRED__";

export function splitInteractiveOutput(stdout: string | null | undefined): {
  stdout: string;
  awaitingInput: boolean;
} {
  if (!stdout) return { stdout: "", awaitingInput: false };
  const markerIndex = stdout.indexOf(IDE_INPUT_SENTINEL);
  if (markerIndex === -1) {
    return { stdout, awaitingInput: false };
  }
  return {
    stdout: stdout.slice(0, markerIndex),
    awaitingInput: true,
  };
}

const PYTHON_PRELUDE_LINES = [
  "import base64 as _chameleon_b64",
  "import builtins as _chameleon_builtins",
  "import io as _chameleon_io",
  "import os as _chameleon_os",
  "import sys as _chameleon_sys",
  "_chameleon_source = _chameleon_b64.b64decode(\"__CHAMELEON_CODE__\").decode(\"utf-8\")",
  "_chameleon_sys.stdin = _chameleon_io.StringIO(_chameleon_sys.stdin.read())",
  "def _chameleon_input(prompt=\"\"):",
  "    if prompt is not None:",
  "        _chameleon_sys.stdout.write(str(prompt))",
  "        _chameleon_sys.stdout.flush()",
  "    _chameleon_line = _chameleon_sys.stdin.readline()",
  "    if _chameleon_line == \"\":",
  "        _chameleon_sys.stdout.flush()",
  "        _chameleon_sys.stderr.flush()",
  "        _chameleon_os.write(1, b\"__CHAMELEON_INPUT_REQUIRED__\\n\")",
  "        _chameleon_os._exit(0)",
  "    if _chameleon_line.endswith(\"\\n\"):",
  "        _chameleon_line = _chameleon_line[:-1]",
  "    if _chameleon_line.endswith(\"\\r\"):",
  "        _chameleon_line = _chameleon_line[:-1]",
  "    return _chameleon_line",
  "_chameleon_builtins.input = _chameleon_input",
  "_chameleon_sys.argv = [\"main.py\"]",
  "_chameleon_globals = {\"__name__\": \"__main__\", \"__builtins__\": _chameleon_builtins, \"__file__\": \"main.py\"}",
  "exec(compile(_chameleon_source, \"main.py\", \"exec\"), _chameleon_globals, _chameleon_globals)",
];

function encodeBase64(source: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(source, "utf8").toString("base64");
  }
  const bytes = new TextEncoder().encode(source);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function wrapPython(source: string): string {
  const encoded = encodeBase64(source);
  return PYTHON_PRELUDE_LINES.map((line) =>
    line.replace("__CHAMELEON_CODE__", encoded)
  ).join("\n");
}

const JAVA_INTERACTIVE_BLOCK = `  static {
    byte[] __chameleonIn = new byte[0];
    try {
      __chameleonIn = System.in.readAllBytes();
    } catch (Throwable __chameleonReadError) {
      __chameleonIn = new byte[0];
    }
    final byte[] __chameleonBuf = __chameleonIn;
    System.setIn(new java.io.InputStream() {
      private int __chameleonPos = 0;
      private void __chameleonNeedInput() {
        try { System.out.flush(); } catch (Throwable __chameleonFlushOut) {}
        try { System.err.flush(); } catch (Throwable __chameleonFlushErr) {}
        try {
          java.io.FileOutputStream __chameleonOut = new java.io.FileOutputStream(java.io.FileDescriptor.out);
          __chameleonOut.write("__CHAMELEON_INPUT_REQUIRED__\\n".getBytes("UTF-8"));
          __chameleonOut.flush();
        } catch (Throwable __chameleonWriteError) {}
        Runtime.getRuntime().halt(0);
      }
      @Override public int read() {
        if (__chameleonPos >= __chameleonBuf.length) __chameleonNeedInput();
        return __chameleonBuf[__chameleonPos++] & 0xff;
      }
      @Override public int read(byte[] b, int off, int len) {
        if (len == 0) return 0;
        if (__chameleonPos >= __chameleonBuf.length) __chameleonNeedInput();
        int __chameleonCount = 0;
        while (__chameleonCount < len && __chameleonPos < __chameleonBuf.length) {
          b[off + __chameleonCount] = __chameleonBuf[__chameleonPos++];
          __chameleonCount++;
        }
        return __chameleonCount;
      }
    });
  }
`;

function findJavaMainClassInsertIndex(source: string): number | null {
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
  if (!chosen) return null;

  const searchFrom = (chosen.index ?? 0) + chosen[0].length;
  const braceIndex = source.indexOf("{", searchFrom);
  if (braceIndex === -1) return null;
  return braceIndex + 1;
}

function wrapJava(source: string): string | null {
  const insertIndex = findJavaMainClassInsertIndex(source);
  if (insertIndex === null) return null;
  return `${source.slice(0, insertIndex)}\n${JAVA_INTERACTIVE_BLOCK}${source.slice(insertIndex)}`;
}

const CPP_PRELUDE = String.raw`#ifndef _GNU_SOURCE
#define _GNU_SOURCE 1
#endif
#include <iostream>
#include <string>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <algorithm>
#include <streambuf>
#include <unistd.h>

namespace _chameleon_runtime {
struct State {
  std::string data;
  size_t pos = 0;
};
inline State& state() {
  static State instance;
  return instance;
}
inline void request_input() {
  std::cout.flush();
  std::cerr.flush();
  std::fflush(stdout);
  std::fflush(stderr);
  const char marker[] = "__CHAMELEON_INPUT_REQUIRED__\n";
  ssize_t ignored = ::write(1, marker, sizeof(marker) - 1);
  (void)ignored;
  ::_exit(0);
}
class StreamBuf : public std::streambuf {
 protected:
  int_type underflow() override {
    State& current = state();
    if (current.pos >= current.data.size()) request_input();
    return traits_type::to_int_type(current.data[current.pos]);
  }
  int_type uflow() override {
    State& current = state();
    if (current.pos >= current.data.size()) request_input();
    return traits_type::to_int_type(current.data[current.pos++]);
  }
  std::streamsize xsgetn(char* target, std::streamsize count) override {
    if (count <= 0) return 0;
    State& current = state();
    if (current.pos >= current.data.size()) request_input();
    size_t available = current.data.size() - current.pos;
    size_t take = std::min<size_t>(static_cast<size_t>(count), available);
    std::memcpy(target, current.data.data() + current.pos, take);
    current.pos += take;
    return static_cast<std::streamsize>(take);
  }
};
inline StreamBuf& buffer() {
  static StreamBuf instance;
  return instance;
}
inline ssize_t cookie_read(void*, char* target, size_t count) {
  if (count == 0) return 0;
  State& current = state();
  if (current.pos >= current.data.size()) request_input();
  size_t available = current.data.size() - current.pos;
  size_t take = std::min<size_t>(count, available);
  std::memcpy(target, current.data.data() + current.pos, take);
  current.pos += take;
  return static_cast<ssize_t>(take);
}
inline int cookie_close(void*) { return 0; }
struct Initializer {
  Initializer() {
    State& current = state();
    char chunk[4096];
    size_t readCount = 0;
    while ((readCount = std::fread(chunk, 1, sizeof(chunk), stdin)) > 0) {
      current.data.append(chunk, readCount);
    }
    std::cin.rdbuf(&buffer());
    cookie_io_functions_t functions = {cookie_read, nullptr, nullptr, cookie_close};
    FILE* stream = fopencookie(nullptr, "r", functions);
    if (stream) stdin = stream;
  }
};
static Initializer initializer;
}  // namespace _chameleon_runtime
`;

const JS_PRELUDE = String.raw`;(function () {
  var fs = require("fs");
  var Readable = require("stream").Readable;
  var raw = Buffer.alloc(0);
  try { raw = fs.readFileSync(0); } catch (error) { raw = Buffer.alloc(0); }
  var position = 0;
  var requested = false;
  var hadConsumer = false;
  var marker = "__CHAMELEON_INPUT_REQUIRED__\n";
  function requestInput() {
    if (requested) return;
    requested = true;
    try {
      process.stdout.write("", function () {
        try { fs.writeSync(1, marker); } catch (error) {}
        process.exit(0);
      });
    } catch (error) {
      try { fs.writeSync(1, marker); } catch (error2) {}
      process.exit(0);
    }
  }
  var stream = new Readable({
    read: function (size) {
      if (
        stream.listenerCount("data") > 0 ||
        stream.listenerCount("readable") > 0 ||
        stream.readableFlowing
      ) {
        hadConsumer = true;
      }
      if (position < raw.length) {
        var chunkSize = Math.max(1, Math.min(size || 65536, raw.length - position));
        var chunk = raw.subarray(position, position + chunkSize);
        position += chunkSize;
        this.push(chunk);
        return;
      }
      setImmediate(function () {
        if (stream.destroyed) return;
        var listening =
          stream.listenerCount("data") > 0 ||
          stream.listenerCount("readable") > 0 ||
          stream.readableFlowing;
        if (listening || !hadConsumer) {
          requestInput();
        }
      });
    }
  });
  stream.isTTY = false;
  stream.setRawMode = function () { return stream; };
  try {
    Object.defineProperty(process, "stdin", {
      value: stream,
      configurable: true,
      enumerable: true,
      writable: true
    });
  } catch (error) {}
})();
`;

const R_PRELUDE = String.raw`.chameleon_stdin_lines <- NULL
.chameleon_stdin_index <- 0L
readline <- function(prompt = "") {
  if (is.null(.chameleon_stdin_lines)) {
    .chameleon_stdin_lines <<- tryCatch(
      readLines(file("stdin"), warn = FALSE),
      error = function(e) character(0)
    )
  }
  if (nzchar(prompt)) {
    cat(prompt)
    flush.console()
  }
  if (.chameleon_stdin_index >= length(.chameleon_stdin_lines)) {
    cat("__CHAMELEON_INPUT_REQUIRED__\n")
    flush.console()
    quit(save = "no", status = 0, runLast = FALSE)
  }
  .chameleon_stdin_index <<- .chameleon_stdin_index + 1L
  .chameleon_stdin_lines[.chameleon_stdin_index]
}
`;

export function buildInteractiveSource(
  language: IdeLanguageId,
  source: string
): string {
  switch (language) {
    case "python":
      return wrapPython(source);
    case "java":
      return wrapJava(source) ?? source;
    case "cpp":
      return `${CPP_PRELUDE}\n${source}`;
    case "javascript":
      return `${JS_PRELUDE}\n${source}`;
    case "r":
      return `${R_PRELUDE}\n${source}`;
    default:
      return source;
  }
}
