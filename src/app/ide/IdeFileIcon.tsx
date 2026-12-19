import type { ReactNode } from "react";
import {
  File,
  FileCode2,
  FileText,
  NotebookTabs,
} from "lucide-react";
import { svg as cLogoSvg } from "thesvg/c";
import { svg as cppLogoSvg } from "thesvg/cplusplus";
import { svg as cssLogoSvg } from "thesvg/css3";
import { svg as htmlLogoSvg } from "thesvg/html5";
import { svg as javaLogoSvg } from "thesvg/java";
import { svg as javascriptLogoSvg } from "thesvg/javascript";
import { variants as jsonLogoVariants } from "thesvg/json";
import { svg as jupyterLogoSvg } from "thesvg/jupyter";
import { variants as markdownLogoVariants } from "thesvg/markdown";
import { svg as pythonLogoSvg } from "thesvg/python";
import { variants as rLogoVariants } from "thesvg/r";
import { svg as typescriptLogoSvg } from "thesvg/typescript";
import { detectIdeFileType, getFileExtension } from "@/lib/ide-languages";
import { cn } from "@/lib/utils";

const SIZE_STYLES = {
  sm: "h-5 w-5 rounded-md p-[3px]",
  md: "h-7 w-7 rounded-lg p-1",
  lg: "h-9 w-9 rounded-xl p-[5px]",
} as const;

const ICON_SIZES = {
  sm: "h-3 w-3",
  md: "h-3.5 w-3.5",
  lg: "h-4 w-4",
} as const;

function namespaceSvgIds(svg: string, prefix: string): string {
  return svg
    .replace(/\bid="([^"]+)"/g, (_, id: string) => `id="${prefix}-${id}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id: string) => `url(#${prefix}-${id})`)
    .replace(
      /(xlink:href|href)="#([^"]+)"/g,
      (_, attribute: string, id: string) => `${attribute}="#${prefix}-${id}"`
    );
}

function applyCurrentColorToUnfilledPaths(svg: string): string {
  return svg.replace(/<path(?![^>]*\bfill=)/g, '<path fill="currentColor"');
}

const LOGOS = {
  c: namespaceSvgIds(cLogoSvg, "ide-c"),
  cpp: namespaceSvgIds(cppLogoSvg, "ide-cpp"),
  css: namespaceSvgIds(cssLogoSvg, "ide-css"),
  html: namespaceSvgIds(htmlLogoSvg, "ide-html"),
  java: namespaceSvgIds(javaLogoSvg, "ide-java"),
  javascript: namespaceSvgIds(javascriptLogoSvg, "ide-javascript"),
  json: namespaceSvgIds(
    applyCurrentColorToUnfilledPaths(jsonLogoVariants.mono),
    "ide-json"
  ),
  jupyter: namespaceSvgIds(jupyterLogoSvg, "ide-jupyter"),
  markdown: namespaceSvgIds(
    applyCurrentColorToUnfilledPaths(markdownLogoVariants.mono),
    "ide-markdown"
  ),
  python: namespaceSvgIds(pythonLogoSvg, "ide-python"),
  r: namespaceSvgIds(applyCurrentColorToUnfilledPaths(rLogoVariants.mono), "ide-r"),
  typescript: namespaceSvgIds(typescriptLogoSvg, "ide-typescript"),
} as const;

interface IdeFileIconProps {
  filename: string;
  size?: keyof typeof SIZE_STYLES;
  className?: string;
}

interface LogoPresentation {
  svg: string;
  textClass?: string;
}

function getLogoPresentation(extension: string): LogoPresentation | null {
  switch (extension) {
    case ".py":
    case ".pyw":
      return { svg: LOGOS.python };
    case ".js":
    case ".mjs":
    case ".cjs":
    case ".jsx":
      return { svg: LOGOS.javascript };
    case ".ts":
    case ".tsx":
      return { svg: LOGOS.typescript };
    case ".java":
      return { svg: LOGOS.java };
    case ".r":
      return { svg: LOGOS.r, textClass: "text-[#276DC3]" };
    case ".cpp":
    case ".cc":
    case ".cxx":
    case ".hpp":
      return { svg: LOGOS.cpp };
    case ".c":
    case ".h":
      return { svg: LOGOS.c };
    case ".ipynb":
      return { svg: LOGOS.jupyter };
    case ".json":
      return { svg: LOGOS.json, textClass: "text-amber-600 dark:text-amber-400" };
    case ".md":
    case ".mdx":
      return { svg: LOGOS.markdown, textClass: "text-slate-600 dark:text-slate-300" };
    case ".html":
    case ".htm":
      return { svg: LOGOS.html };
    case ".css":
      return { svg: LOGOS.css };
    default:
      return null;
  }
}

export default function IdeFileIcon({
  filename,
  size = "md",
  className,
}: IdeFileIconProps) {
  const extension = getFileExtension(filename);
  const fileType = detectIdeFileType(filename);
  const iconClass = ICON_SIZES[size];
  const logo = getLogoPresentation(extension);

  let fallbackIcon: ReactNode = <File className={iconClass} />;

  if (extension === ".txt") {
    fallbackIcon = <FileText className={iconClass} />;
  } else if (extension === ".ipynb") {
    fallbackIcon = <NotebookTabs className={iconClass} />;
  } else if (fileType.runnable) {
    fallbackIcon = <FileCode2 className={iconClass} />;
  }

  return (
    <span
      aria-hidden="true"
      title={fileType.label}
      style={
        logo
          ? {
              backgroundColor: `${fileType.color}12`,
              borderColor: `${fileType.color}3d`,
            }
          : undefined
      }
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden border shadow-sm",
        logo
          ? "bg-background/80"
          : "border-border/60 bg-muted/50 text-muted-foreground",
        SIZE_STYLES[size],
        logo?.textClass,
        className
      )}
    >
      {logo ? (
        <span
          className="flex h-full w-full items-center justify-center [&>svg]:h-full [&>svg]:w-full [&>svg]:max-h-full [&>svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: logo.svg }}
        />
      ) : (
        fallbackIcon
      )}
    </span>
  );
}
