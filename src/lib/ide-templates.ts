import type { IdeFileTypeInfo } from "./ide-languages";
import { createEmptyNotebookContent } from "./ide-notebook";

function toIdentifier(value: string): string {
  return value.replace(/[^A-Za-z0-9_$]/g, "");
}

function deriveJavaClassName(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, "");
  let className = toIdentifier(stem);
  if (!className) return "Main";
  if (/^[0-9]/.test(className)) className = `Main${className}`;
  return className;
}

function deriveHeaderGuard(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, "");
  const normalized = stem
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
  if (!normalized) return "HEADER_H";
  return /^[0-9]/.test(normalized) ? `H_${normalized}_H` : `${normalized}_H`;
}

export function createIdeFileTemplate(
  fileName: string,
  fileType: IdeFileTypeInfo
): string {
  if (fileType.kind === "jupyter") {
    return createEmptyNotebookContent();
  }

  switch (fileType.kind) {
    case "python":
      return `def main():
    print("Hello, World!")


if __name__ == "__main__":
    main()
`;
    case "javascript":
      return `function main() {
  console.log("Hello, World!");
}

main();
`;
    case "java": {
      const className = deriveJavaClassName(fileName);
      return `public class ${className} {

    public static void main(String[] args) {
        System.out.println("Hello, World!");
    }
}
`;
    }
    case "r":
      return `main <- function() {
  cat("Hello, World!\\n")
}

main()
`;
    case "cpp":
      return `#include <iostream>

int main() {
    std::cout << "Hello, World!" << std::endl;
    return 0;
}
`;
    default:
      break;
  }

  switch (fileType.extension) {
    case ".c":
      return `#include <stdio.h>

int main(void) {
    printf("Hello, World!\\n");
    return 0;
}
`;
    case ".h": {
      const guard = deriveHeaderGuard(fileName);
      return `#ifndef ${guard}
#define ${guard}

#endif
`;
    }
    case ".hpp":
      return `#pragma once
`;
    case ".ts":
      return `function main(): void {
  console.log("Hello, World!");
}

main();
`;
    case ".tsx":
      return `export default function App() {
  return <main>Hello, World!</main>;
}
`;
    case ".html":
    case ".htm":
      return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Hello, World!</title>
  </head>
  <body>
    <h1>Hello, World!</h1>
  </body>
</html>
`;
    case ".md":
    case ".mdx":
      return "# Hello, World!\n\n";
    case ".json":
      return "{}\n";
    default:
      return "";
  }
}
