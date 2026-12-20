const ERROR_MESSAGE_KEYS = [
  "message",
  "error",
  "error_description",
  "detail",
  "details",
  "hint",
  "reason",
];

function extractMessage(value: unknown, depth: number): string {
  if (depth > 4 || value == null) return "";

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed && trimmed !== "[object Object]" ? trimmed : "";
  }

  if (value instanceof Error) {
    const message = value.message.trim();
    return message && message !== "[object Object]" ? message : "";
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ERROR_MESSAGE_KEYS) {
      const message = extractMessage(record[key], depth + 1);
      if (message) return message;
    }
  }

  return "";
}

export function getIdeErrorMessage(error: unknown, fallback: string): string {
  return extractMessage(error, 0) || fallback;
}
