export type IdeLanguageId = "python" | "javascript" | "java" | "r" | "cpp";
export type IdeFileKind = IdeLanguageId | "jupyter" | "markdown" | "plain";

export interface IdeLanguageConfig {
  id: IdeLanguageId;
  label: string;
  shortLabel: string;
  description: string;
  judge0LanguageId: number;
  extensions: string[];
  color: string;
}

export const IDE_LANGUAGES: Record<IdeLanguageId, IdeLanguageConfig> = {
  python: {
    id: "python",
    label: "Python",
    shortLabel: "PY",
    description: "Python 3.14",
    judge0LanguageId: 113,
    extensions: [".py", ".pyw"],
    color: "#3776AB",
  },
  javascript: {
    id: "javascript",
    label: "JavaScript",
    shortLabel: "JS",
    description: "Node.js 22",
    judge0LanguageId: 102,
    extensions: [".js", ".mjs", ".cjs", ".jsx"],
    color: "#F7DF1E",
  },
  java: {
    id: "java",
    label: "Java",
    shortLabel: "JAVA",
    description: "OpenJDK 17",
    judge0LanguageId: 91,
    extensions: [".java"],
    color: "#E76F00",
  },
  r: {
    id: "r",
    label: "R",
    shortLabel: "R",
    description: "R 4.4",
    judge0LanguageId: 99,
    extensions: [".r"],
    color: "#276DC3",
  },
  cpp: {
    id: "cpp",
    label: "C++",
    shortLabel: "C++",
    description: "GCC 14",
    judge0LanguageId: 105,
    extensions: [".cpp", ".cc", ".cxx"],
    color: "#00599C",
  },
};

export const IDE_LANGUAGE_LIST = Object.values(IDE_LANGUAGES);
export const IDE_SUPPORTED_EXTENSIONS = [".py", ".js", ".java", ".r", ".cpp", ".ipynb"];

export interface IdeFileTypeInfo {
  kind: IdeFileKind;
  label: string;
  description: string;
  runtime: IdeLanguageId | null;
  runnable: boolean;
  color: string;
  extension: string;
}

const LANGUAGE_BY_EXTENSION = new Map<string, IdeLanguageId>();

for (const language of IDE_LANGUAGE_LIST) {
  for (const extension of language.extensions) {
    LANGUAGE_BY_EXTENSION.set(extension, language.id);
  }
}

export function getFileExtension(filename: string): string {
  const trimmed = filename.trim().toLowerCase();
  const dot = trimmed.lastIndexOf(".");
  if (dot <= 0 || dot === trimmed.length - 1) return "";
  return trimmed.slice(dot);
}

export function detectIdeFileType(filename: string): IdeFileTypeInfo {
  const extension = getFileExtension(filename);

  if (!extension) {
    return {
      kind: "plain",
      label: "Plain text",
      description: "Add a supported extension to enable execution",
      runtime: null,
      runnable: false,
      color: "#64748B",
      extension: "",
    };
  }

  if (extension === ".ipynb") {
    return {
      kind: "jupyter",
      label: "Jupyter Notebook",
      description: "Python notebook (.ipynb)",
      runtime: "python",
      runnable: true,
      color: "#F37626",
      extension,
    };
  }

  const languageId = LANGUAGE_BY_EXTENSION.get(extension);
  if (languageId) {
    const language = IDE_LANGUAGES[languageId];
    return {
      kind: languageId,
      label: language.label,
      description: language.description,
      runtime: languageId,
      runnable: true,
      color: language.color,
      extension,
    };
  }

  const previewTypes: Record<string, { label: string; color: string }> = {
    ".json": { label: "JSON", color: "#CA8A04" },
    ".md": { label: "Markdown", color: "#64748B" },
    ".mdx": { label: "MDX", color: "#64748B" },
    ".ts": { label: "TypeScript", color: "#3178C6" },
    ".tsx": { label: "TSX", color: "#3178C6" },
    ".html": { label: "HTML", color: "#E34F26" },
    ".htm": { label: "HTML", color: "#E34F26" },
    ".css": { label: "CSS", color: "#1572B6" },
    ".h": { label: "C/C++ header", color: "#00599C" },
    ".hpp": { label: "C++ header", color: "#00599C" },
    ".c": { label: "C source", color: "#00599C" },
    ".txt": { label: "Text file", color: "#64748B" },
  };

  const preview = previewTypes[extension];
  if (preview) {
    const isMarkdown = extension === ".md" || extension === ".mdx";
    return {
      kind: isMarkdown ? "markdown" : "plain",
      label: preview.label,
      description: isMarkdown
        ? "Markdown preview with LaTeX support"
        : "Preview only — execution is not supported",
      runtime: null,
      runnable: false,
      color: preview.color,
      extension,
    };
  }

  return {
    kind: "plain",
    label: `${extension.slice(1).toUpperCase()} file`,
    description: "Preview only — execution is not supported",
    runtime: null,
    runnable: false,
    color: "#64748B",
    extension,
  };
}

export function isIdeLanguage(value: unknown): value is IdeLanguageId {
  return typeof value === "string" && value in IDE_LANGUAGES;
}
