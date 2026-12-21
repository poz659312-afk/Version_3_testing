"use client";

import { useMemo, type CSSProperties } from "react";
import CodeMirror, {
  EditorState,
  EditorView,
  type Extension,
} from "@uiw/react-codemirror";
import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import {
  HighlightStyle,
  indentUnit,
  StreamLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import { r } from "@codemirror/legacy-modes/mode/r";
import { tags as t } from "@lezer/highlight";
import type { IdeLanguageId } from "@/lib/ide-languages";
import { useTheme } from "@/components/theme-provider";
import {
  getIdeCodeTheme,
  resolveIdeCodePalette,
  useIdeSettings,
} from "./ide-settings";

interface CodeEditorProps {
  language: IdeLanguageId | null;
  filename?: string;
  value: string;
  onChange: (value: string) => void;
  onCursorChange?: (cursor: { line: number; column: number }) => void;
  height?: string;
  minHeight?: string;
  className?: string;
  placeholder?: string;
  autoFocus?: boolean;
  readOnly?: boolean;
}

function getLanguageExtension(
  language: IdeLanguageId | null,
  filename?: string
): Extension[] {
  const lowerName = filename?.toLowerCase() ?? "";
  const isJsx = lowerName.endsWith(".jsx") || lowerName.endsWith(".tsx");
  const isTypeScript = lowerName.endsWith(".ts") || lowerName.endsWith(".tsx");

  switch (language) {
    case "python":
      return [python()];
    case "javascript":
      return [javascript({ jsx: lowerName.endsWith(".jsx"), typescript: false })];
    case "java":
      return [java()];
    case "r":
      return [StreamLanguage.define(r)];
    case "cpp":
      return [cpp()];
    case null:
      if (isTypeScript || lowerName.endsWith(".jsx")) {
        return [javascript({ jsx: isJsx, typescript: isTypeScript })];
      }
      return [];
  }
}

export default function CodeEditor({
  language,
  filename,
  value,
  onChange,
  onCursorChange,
  height = "100%",
  minHeight,
  className,
  placeholder,
  autoFocus,
  readOnly = false,
}: CodeEditorProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme ? resolvedTheme === "dark" : true;
  const { settings } = useIdeSettings();
  const codeTheme = getIdeCodeTheme(settings.codeTheme);
  const themeIsDark = codeTheme.followsSite ? isDark : codeTheme.dark;
  const palette = useMemo(
    () => resolveIdeCodePalette(settings.codeTheme, isDark),
    [settings.codeTheme, isDark]
  );

  const extensions = useMemo(() => {
    const editorTheme = EditorView.theme(
      {
        "&": {
          backgroundColor: palette.background,
          color: palette.text,
        },
        ".cm-content": {
          caretColor: palette.caret,
        },
        ".cm-scroller": {
          fontFamily:
            "var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        },
        ".cm-gutters": {
          backgroundColor: palette.gutterBackground,
          color: palette.gutterText,
          borderRight: `1px solid ${palette.border}`,
        },
        ".cm-activeLine": {
          backgroundColor: palette.activeLine,
        },
        ".cm-activeLineGutter": {
          backgroundColor: palette.activeLineGutter,
          color: palette.text,
        },
        "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
          {
            backgroundColor: palette.selection,
          },
        ".cm-cursor, .cm-dropCursor": {
          borderLeftColor: palette.caret,
        },
        ".cm-matchingBracket": {
          backgroundColor: palette.matchingBracket,
          outline: `1px solid ${palette.matchingBracketOutline}`,
        },
        ".cm-panels": {
          backgroundColor: palette.panelBackground,
          color: palette.panelText,
          borderColor: palette.border,
        },
        ".cm-tooltip": {
          backgroundColor: palette.panelBackground,
          color: palette.panelText,
          border: `1px solid ${palette.border}`,
        },
        ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
          backgroundColor: palette.accent,
          color: palette.accentText,
        },
        ".cm-searchMatch": {
          backgroundColor: palette.selectionMatch,
        },
        ".cm-searchMatch.cm-searchMatch-selected": {
          backgroundColor: palette.selectionMatch,
          outline: `1px solid ${palette.accent}`,
        },
        ".cm-foldPlaceholder": {
          backgroundColor: palette.gutterBackground,
          borderColor: palette.border,
          color: palette.muted,
        },
      },
      { dark: themeIsDark }
    );

    const highlightStyle = HighlightStyle.define(
      [
        {
          tag: [
            t.keyword,
            t.controlKeyword,
            t.definitionKeyword,
            t.moduleKeyword,
            t.operatorKeyword,
            t.modifier,
            t.self,
          ],
          color: palette.keyword,
        },
        {
          tag: [
            t.string,
            t.special(t.string),
            t.docString,
            t.character,
            t.attributeValue,
          ],
          color: palette.string,
        },
        {
          tag: [t.comment, t.lineComment, t.blockComment, t.docComment],
          color: palette.comment,
          fontStyle: "italic",
        },
        {
          tag: [t.number, t.integer, t.float, t.bool, t.null, t.atom],
          color: palette.number,
        },
        {
          tag: [
            t.function(t.variableName),
            t.function(t.propertyName),
            t.macroName,
          ],
          color: palette.function,
        },
        {
          tag: [t.typeName, t.className, t.namespace, t.definition(t.typeName)],
          color: palette.type,
        },
        {
          tag: [t.propertyName, t.attributeName],
          color: palette.property,
        },
        {
          tag: [t.variableName, t.labelName, t.constant(t.variableName)],
          color: palette.text,
        },
        {
          tag: [t.operator, t.punctuation, t.bracket],
          color: palette.operator,
        },
        {
          tag: [t.meta, t.processingInstruction, t.annotation],
          color: palette.comment,
        },
        {
          tag: t.invalid,
          color: "#ef4444",
        },
      ],
      { themeType: themeIsDark ? "dark" : "light" }
    );

    return [
      ...getLanguageExtension(language, filename),
      EditorState.tabSize.of(settings.tabSize),
      indentUnit.of(" ".repeat(settings.tabSize)),
      editorTheme,
      syntaxHighlighting(highlightStyle),
      ...(settings.lineWrapping ? [EditorView.lineWrapping] : []),
    ];
  }, [
    filename,
    language,
    palette,
    settings.lineWrapping,
    settings.tabSize,
    themeIsDark,
  ]);

  return (
    <CodeMirror
      value={value}
      height={height}
      minHeight={minHeight}
      style={
        {
          "--ide-code-font-size": `${settings.fontSize}px`,
          height,
          minHeight,
        } as CSSProperties
      }
      theme="none"
      editable={!readOnly}
      readOnly={readOnly}
      extensions={extensions}
      className={className}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={readOnly ? () => undefined : onChange}
      onUpdate={(viewUpdate) => {
        if (
          !onCursorChange ||
          (!viewUpdate.selectionSet && !viewUpdate.docChanged)
        ) {
          return;
        }

        const head = viewUpdate.state.selection.main.head;
        const line = viewUpdate.state.doc.lineAt(head);
        onCursorChange({
          line: line.number,
          column: head - line.from + 1,
        });
      }}
      basicSetup={{
        lineNumbers: settings.lineNumbers,
        highlightActiveLineGutter:
          settings.highlightActiveLine && settings.lineNumbers,
        highlightSpecialChars: true,
        history: true,
        foldGutter: settings.foldGutter,
        drawSelection: true,
        dropCursor: true,
        allowMultipleSelections: true,
        indentOnInput: true,
        bracketMatching: settings.bracketMatching,
        closeBrackets: settings.autoCloseBrackets,
        autocompletion: true,
        rectangularSelection: true,
        crosshairCursor: false,
        highlightActiveLine: settings.highlightActiveLine,
        highlightSelectionMatches: true,
        searchKeymap: true,
      }}
    />
  );
}
