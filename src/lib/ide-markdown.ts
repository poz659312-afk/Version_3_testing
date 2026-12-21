const BARE_LATEX_ENVIRONMENTS = [
  "align",
  "alignat",
  "displaymath",
  "equation",
  "eqnarray",
  "flalign",
  "gather",
  "multline",
] as const;

function normalizeMathDelimiters(text: string): string {
  return text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_match, math: string) => {
      return `\n\n$$\n${math.trim()}\n$$\n\n`;
    })
    .replace(/\\\((.+?)\\\)/g, (_match, math: string) => `$${math.trim()}$`)
    .replace(
      new RegExp(
        String.raw`(^|[^$])(\\begin\{(${BARE_LATEX_ENVIRONMENTS.join("|")})\*?\}[\s\S]*?\\end\{\3\*?\})(?!\$)`,
        "g"
      ),
      (_match, prefix: string, math: string) =>
        `${prefix}\n\n$$\n${math.trim()}\n$$\n\n`
    );
}

function normalizeOutsideInlineCode(text: string): string {
  return text
    .split(/(`+[^`]*?`+)/g)
    .map((part) => (part.startsWith("`") ? part : normalizeMathDelimiters(part)))
    .join("");
}

/**
 * remark-math understands $...$ and $$...$$, while LaTeX authors commonly
 * write \(...\), \[...\], or a bare equation environment. Normalize those
 * forms for rendering without changing the saved Markdown or code samples.
 */
export function normalizeIdeMarkdownMath(markdown: string): string {
  const lines = markdown.split("\n");
  const normalized: string[] = [];
  let prose: string[] = [];
  let fenceMarker: string | null = null;

  const flushProse = () => {
    if (prose.length === 0) return;
    normalized.push(normalizeOutsideInlineCode(prose.join("\n")));
    prose = [];
  };

  for (const line of lines) {
    const fence = line.match(/^\s*(```+|~~~+)/)?.[1] ?? null;

    if (fenceMarker) {
      normalized.push(line);
      if (fence?.startsWith(fenceMarker[0]) && fence.length >= fenceMarker.length) {
        fenceMarker = null;
      }
      continue;
    }

    if (fence) {
      flushProse();
      fenceMarker = fence;
      normalized.push(line);
      continue;
    }

    prose.push(line);
  }

  flushProse();
  return normalized.join("\n");
}
