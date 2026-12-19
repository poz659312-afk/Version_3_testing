"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type IdeCodeThemeId =
  | "chameleon"
  | "one-dark"
  | "dracula"
  | "nord"
  | "monokai"
  | "github-dark"
  | "github-light"
  | "solarized-light";

export type IdeTabSize = 2 | 4 | 8;

export interface IdeSettings {
  codeTheme: IdeCodeThemeId;
  fontSize: number;
  tabSize: IdeTabSize;
  lineWrapping: boolean;
  lineNumbers: boolean;
  highlightActiveLine: boolean;
  autoCloseBrackets: boolean;
  bracketMatching: boolean;
  foldGutter: boolean;
}

export interface IdeCodePalette {
  background: string;
  gutterBackground: string;
  gutterText: string;
  text: string;
  muted: string;
  caret: string;
  accent: string;
  accentText: string;
  border: string;
  selection: string;
  activeLine: string;
  activeLineGutter: string;
  selectionMatch: string;
  matchingBracket: string;
  matchingBracketOutline: string;
  panelBackground: string;
  panelText: string;
  keyword: string;
  string: string;
  comment: string;
  number: string;
  function: string;
  type: string;
  property: string;
  operator: string;
}

export interface IdeCodeThemeDefinition {
  id: IdeCodeThemeId;
  label: string;
  hint: string;
  followsSite?: boolean;
  dark: boolean;
  palette?: IdeCodePalette;
}

export const IDE_SETTINGS_STORAGE_KEY = "chameleon_ide_settings";
export const IDE_FONT_SIZE_MIN = 11;
export const IDE_FONT_SIZE_MAX = 22;

export const DEFAULT_IDE_SETTINGS: IdeSettings = {
  codeTheme: "chameleon",
  fontSize: 13.5,
  tabSize: 4,
  lineWrapping: true,
  lineNumbers: true,
  highlightActiveLine: true,
  autoCloseBrackets: true,
  bracketMatching: true,
  foldGutter: true,
};

function createFixedPalette(options: {
  background: string;
  gutterBackground: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  keyword: string;
  string: string;
  comment: string;
  number: string;
  function: string;
  type: string;
  property: string;
  operator: string;
}): IdeCodePalette {
  const border = `color-mix(in srgb, ${options.text} 14%, transparent)`;

  return {
    background: options.background,
    gutterBackground: options.gutterBackground,
    gutterText: options.muted,
    text: options.text,
    muted: options.muted,
    caret: options.accent,
    accent: options.accent,
    accentText: options.accentText,
    border,
    selection: `color-mix(in srgb, ${options.accent} 30%, transparent)`,
    activeLine: `color-mix(in srgb, ${options.text} 6%, transparent)`,
    activeLineGutter: `color-mix(in srgb, ${options.accent} 16%, transparent)`,
    selectionMatch: `color-mix(in srgb, ${options.keyword} 26%, transparent)`,
    matchingBracket: `color-mix(in srgb, ${options.accent} 22%, transparent)`,
    matchingBracketOutline: `color-mix(in srgb, ${options.accent} 70%, transparent)`,
    panelBackground: options.background,
    panelText: options.text,
    keyword: options.keyword,
    string: options.string,
    comment: options.comment,
    number: options.number,
    function: options.function,
    type: options.type,
    property: options.property,
    operator: options.operator,
  };
}

function createChameleonPalette(isDark: boolean): IdeCodePalette {
  return {
    background: "var(--card)",
    gutterBackground: "var(--muted)",
    gutterText: "var(--muted-foreground)",
    text: "var(--foreground)",
    muted: "var(--muted-foreground)",
    caret: "var(--primary)",
    accent: "var(--primary)",
    accentText: "var(--primary-foreground)",
    border: "var(--border)",
    selection: "color-mix(in srgb, var(--primary) 24%, transparent)",
    activeLine: "color-mix(in srgb, var(--primary) 8%, transparent)",
    activeLineGutter: "color-mix(in srgb, var(--primary) 12%, transparent)",
    selectionMatch: "color-mix(in srgb, var(--primary) 25%, transparent)",
    matchingBracket: "color-mix(in srgb, var(--primary) 16%, transparent)",
    matchingBracketOutline:
      "color-mix(in srgb, var(--primary) 55%, transparent)",
    panelBackground: "var(--popover)",
    panelText: "var(--popover-foreground)",
    keyword: isDark
      ? "var(--primary)"
      : "color-mix(in srgb, var(--primary) 55%, var(--foreground))",
    string: isDark ? "hsl(96 48% 64%)" : "hsl(142 62% 32%)",
    comment: "var(--muted-foreground)",
    number: isDark ? "hsl(28 92% 66%)" : "hsl(24 82% 44%)",
    function: isDark ? "hsl(199 88% 68%)" : "hsl(205 85% 40%)",
    type: isDark ? "hsl(48 88% 68%)" : "hsl(34 82% 38%)",
    property: isDark ? "hsl(266 82% 78%)" : "hsl(265 62% 46%)",
    operator: "var(--muted-foreground)",
  };
}

export const IDE_CODE_THEMES: IdeCodeThemeDefinition[] = [
  {
    id: "chameleon",
    label: "Chameleon",
    hint: "Follows your site theme",
    followsSite: true,
    dark: false,
  },
  {
    id: "one-dark",
    label: "One Dark",
    hint: "Classic dark palette",
    dark: true,
    palette: createFixedPalette({
      background: "#282c34",
      gutterBackground: "#21252b",
      text: "#abb2bf",
      muted: "#6b7280",
      accent: "#61afef",
      accentText: "#10141b",
      keyword: "#c678dd",
      string: "#98c379",
      comment: "#7f848e",
      number: "#d19a66",
      function: "#61afef",
      type: "#e5c07b",
      property: "#e06c75",
      operator: "#56b6c2",
    }),
  },
  {
    id: "dracula",
    label: "Dracula",
    hint: "Vivid dark palette",
    dark: true,
    palette: createFixedPalette({
      background: "#282a36",
      gutterBackground: "#21222c",
      text: "#f8f8f2",
      muted: "#6272a4",
      accent: "#bd93f9",
      accentText: "#1c1d26",
      keyword: "#ff79c6",
      string: "#f1fa8c",
      comment: "#7d8bb5",
      number: "#bd93f9",
      function: "#50fa7b",
      type: "#8be9fd",
      property: "#ffb86c",
      operator: "#ff79c6",
    }),
  },
  {
    id: "nord",
    label: "Nord",
    hint: "Calm arctic blues",
    dark: true,
    palette: createFixedPalette({
      background: "#2e3440",
      gutterBackground: "#272c36",
      text: "#d8dee9",
      muted: "#7b88a1",
      accent: "#88c0d0",
      accentText: "#1b2029",
      keyword: "#81a1c1",
      string: "#a3be8c",
      comment: "#6d7a96",
      number: "#b48ead",
      function: "#88c0d0",
      type: "#8fbcbb",
      property: "#d8dee9",
      operator: "#81a1c1",
    }),
  },
  {
    id: "monokai",
    label: "Monokai",
    hint: "High-contrast classic",
    dark: true,
    palette: createFixedPalette({
      background: "#272822",
      gutterBackground: "#1e1f1c",
      text: "#f8f8f2",
      muted: "#8f8c7c",
      accent: "#a6e22e",
      accentText: "#181a14",
      keyword: "#f92672",
      string: "#e6db74",
      comment: "#8a8671",
      number: "#ae81ff",
      function: "#a6e22e",
      type: "#66d9ef",
      property: "#fd971f",
      operator: "#f92672",
    }),
  },
  {
    id: "github-dark",
    label: "GitHub Dark",
    hint: "Clean and crisp",
    dark: true,
    palette: createFixedPalette({
      background: "#0d1117",
      gutterBackground: "#010409",
      text: "#c9d1d9",
      muted: "#8b949e",
      accent: "#58a6ff",
      accentText: "#06101f",
      keyword: "#ff7b72",
      string: "#a5d6ff",
      comment: "#8b949e",
      number: "#79c0ff",
      function: "#d2a8ff",
      type: "#ffa657",
      property: "#7ee787",
      operator: "#ff7b72",
    }),
  },
  {
    id: "github-light",
    label: "GitHub Light",
    hint: "Bright and focused",
    dark: false,
    palette: createFixedPalette({
      background: "#ffffff",
      gutterBackground: "#f6f8fa",
      text: "#24292f",
      muted: "#6e7781",
      accent: "#0969da",
      accentText: "#ffffff",
      keyword: "#cf222e",
      string: "#0a3069",
      comment: "#6e7781",
      number: "#0550ae",
      function: "#8250df",
      type: "#953800",
      property: "#116329",
      operator: "#cf222e",
    }),
  },
  {
    id: "solarized-light",
    label: "Solarized Light",
    hint: "Warm paper palette",
    dark: false,
    palette: createFixedPalette({
      background: "#fdf6e3",
      gutterBackground: "#eee8d5",
      text: "#586e75",
      muted: "#93a1a1",
      accent: "#268bd2",
      accentText: "#fdf6e3",
      keyword: "#859900",
      string: "#2aa198",
      comment: "#93a1a1",
      number: "#d33682",
      function: "#268bd2",
      type: "#b58900",
      property: "#cb4b16",
      operator: "#859900",
    }),
  },
];

export function getIdeCodeTheme(
  id: IdeCodeThemeId
): IdeCodeThemeDefinition {
  return (
    IDE_CODE_THEMES.find((theme) => theme.id === id) ?? IDE_CODE_THEMES[0]
  );
}

export function resolveIdeCodePalette(
  id: IdeCodeThemeId,
  isDark: boolean
): IdeCodePalette {
  const theme = getIdeCodeTheme(id);

  if (theme.followsSite) {
    return createChameleonPalette(isDark);
  }

  return theme.palette ?? createChameleonPalette(isDark);
}

function sanitizeIdeSettings(value: unknown): IdeSettings {
  if (!value || typeof value !== "object") {
    return DEFAULT_IDE_SETTINGS;
  }

  const raw = value as Partial<Record<keyof IdeSettings, unknown>>;
  const codeTheme = IDE_CODE_THEMES.some(
    (theme) => theme.id === raw.codeTheme
  )
    ? (raw.codeTheme as IdeCodeThemeId)
    : DEFAULT_IDE_SETTINGS.codeTheme;

  const fontSize =
    typeof raw.fontSize === "number" && Number.isFinite(raw.fontSize)
      ? Math.min(
          IDE_FONT_SIZE_MAX,
          Math.max(
            IDE_FONT_SIZE_MIN,
            Math.round(raw.fontSize * 2) / 2
          )
        )
      : DEFAULT_IDE_SETTINGS.fontSize;

  const tabSize: IdeTabSize =
    raw.tabSize === 2 || raw.tabSize === 4 || raw.tabSize === 8
      ? raw.tabSize
      : DEFAULT_IDE_SETTINGS.tabSize;

  const readBoolean = (
    input: unknown,
    fallback: boolean
  ): boolean => (typeof input === "boolean" ? input : fallback);

  return {
    codeTheme,
    fontSize,
    tabSize,
    lineWrapping: readBoolean(
      raw.lineWrapping,
      DEFAULT_IDE_SETTINGS.lineWrapping
    ),
    lineNumbers: readBoolean(
      raw.lineNumbers,
      DEFAULT_IDE_SETTINGS.lineNumbers
    ),
    highlightActiveLine: readBoolean(
      raw.highlightActiveLine,
      DEFAULT_IDE_SETTINGS.highlightActiveLine
    ),
    autoCloseBrackets: readBoolean(
      raw.autoCloseBrackets,
      DEFAULT_IDE_SETTINGS.autoCloseBrackets
    ),
    bracketMatching: readBoolean(
      raw.bracketMatching,
      DEFAULT_IDE_SETTINGS.bracketMatching
    ),
    foldGutter: readBoolean(
      raw.foldGutter,
      DEFAULT_IDE_SETTINGS.foldGutter
    ),
  };
}

function readStoredSettings(): IdeSettings {
  if (typeof window === "undefined") {
    return DEFAULT_IDE_SETTINGS;
  }

  try {
    const raw = window.localStorage.getItem(IDE_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_IDE_SETTINGS;
    }
    return sanitizeIdeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_IDE_SETTINGS;
  }
}

interface IdeSettingsContextValue {
  settings: IdeSettings;
  hydrated: boolean;
  updateSettings: (patch: Partial<IdeSettings>) => void;
  resetSettings: () => void;
}

const IdeSettingsContext = createContext<IdeSettingsContextValue>({
  settings: DEFAULT_IDE_SETTINGS,
  hydrated: false,
  updateSettings: () => undefined,
  resetSettings: () => undefined,
});

export function IdeSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<IdeSettings>(DEFAULT_IDE_SETTINGS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setSettings(readStoredSettings());
    setHydrated(true);

    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === IDE_SETTINGS_STORAGE_KEY) {
        setSettings(readStoredSettings());
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const persistSettings = useCallback((next: IdeSettings) => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      window.localStorage.setItem(
        IDE_SETTINGS_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage quota or private-mode failures; in-memory settings still apply.
    }
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<IdeSettings>) => {
      setSettings((previous) => {
        const next = sanitizeIdeSettings({ ...previous, ...patch });
        persistSettings(next);
        return next;
      });
    },
    [persistSettings]
  );

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_IDE_SETTINGS);
    persistSettings(DEFAULT_IDE_SETTINGS);
  }, [persistSettings]);

  const value = useMemo(
    () => ({ settings, hydrated, updateSettings, resetSettings }),
    [settings, hydrated, updateSettings, resetSettings]
  );

  return (
    <IdeSettingsContext.Provider value={value}>
      {children}
    </IdeSettingsContext.Provider>
  );
}

export function useIdeSettings() {
  return useContext(IdeSettingsContext);
}
