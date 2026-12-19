"use client";

import { useState } from "react";
import { Check, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import {
  IDE_CODE_THEMES,
  IDE_FONT_SIZE_MAX,
  IDE_FONT_SIZE_MIN,
  getIdeCodeTheme,
  resolveIdeCodePalette,
  useIdeSettings,
  type IdeCodeThemeDefinition,
  type IdeTabSize,
} from "./ide-settings";

const TAB_SIZES: IdeTabSize[] = [2, 4, 8];

function ThemePreviewCard({
  theme,
  isDark,
  active,
  onSelect,
}: {
  theme: IdeCodeThemeDefinition;
  isDark: boolean;
  active: boolean;
  onSelect: () => void;
}) {
  const palette = resolveIdeCodePalette(theme.id, isDark);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      title={theme.hint}
      className={cn(
        "group relative rounded-xl border p-1.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
        active
          ? "border-primary bg-primary/10 shadow-sm ring-1 ring-primary/30"
          : "border-border/60 bg-background/40 hover:border-primary/40 hover:bg-primary/5"
      )}
    >
      <span
        className="block overflow-hidden rounded-lg border border-black/10"
        style={{ backgroundColor: palette.background }}
      >
        <span className="flex">
          <span
            className="block w-3.5 shrink-0 py-1.5 text-center font-mono text-[7px] leading-[1.7]"
            style={{
              backgroundColor: palette.gutterBackground,
              color: palette.gutterText,
            }}
          >
            1
            <br />
            2
            <br />
            3
          </span>
          <span className="block min-w-0 flex-1 px-1.5 py-1.5 font-mono text-[8px] leading-[1.7]">
            <span className="block truncate">
              <span style={{ color: palette.keyword }}>def</span>{" "}
              <span style={{ color: palette.function }}>solve</span>
              <span style={{ color: palette.operator }}>(</span>
              <span style={{ color: palette.property }}>n</span>
              <span style={{ color: palette.operator }}>):</span>
            </span>
            <span className="block truncate pl-2">
              <span style={{ color: palette.keyword }}>return</span>{" "}
              <span style={{ color: palette.number }}>42</span>{" "}
              <span style={{ color: palette.comment }}># ok</span>
            </span>
            <span className="block truncate pl-2">
              <span style={{ color: palette.string }}>&quot;hi&quot;</span>
            </span>
          </span>
        </span>
      </span>

      <span className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
        <span className="min-w-0">
          <span className="block truncate text-[11px] font-semibold leading-tight text-foreground">
            {theme.label}
          </span>
          <span className="block truncate text-[9px] leading-tight text-muted-foreground">
            {theme.hint}
          </span>
        </span>
        {active ? (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="h-2.5 w-2.5" strokeWidth={3} />
          </span>
        ) : null}
      </span>
    </button>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onCheckedChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="min-w-0">
        <span className="block text-xs font-medium leading-tight text-foreground">
          {label}
        </span>
        <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
          {description}
        </span>
      </span>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-label={label}
      />
    </div>
  );
}

export function IdeTabSizeStatus() {
  const { settings } = useIdeSettings();

  return (
    <span className="hidden font-mono md:inline">
      Spaces: {settings.tabSize}
    </span>
  );
}

export function IdeSettingsMenu() {
  const [open, setOpen] = useState(false);
  const { settings, updateSettings, resetSettings } = useIdeSettings();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme ? resolvedTheme === "dark" : true;
  const activeTheme = getIdeCodeTheme(settings.codeTheme);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Editor settings"
          title="Editor settings (saved locally)"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-primary/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
            open && "bg-primary/10 text-foreground"
          )}
        >
          <SlidersHorizontal className="h-3 w-3" />
          <span>Settings</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={10}
        collisionPadding={12}
        className="ide-settings-panel w-[min(372px,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border-border/60 bg-card/95 p-0 shadow-2xl backdrop-blur-xl"
        style={{ maxHeight: "min(74dvh, 620px)" }}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border/60 bg-card/95 px-4 py-3 backdrop-blur-xl">
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-foreground">
              Editor settings
            </p>
            <p className="text-[10px] text-muted-foreground">
              Saved locally in this browser
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary">
            {activeTheme.label}
          </span>
        </div>

        <div className="px-4 py-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Syntax theme
            </p>
            <span className="text-[10px] text-muted-foreground">
              {IDE_CODE_THEMES.length} themes
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {IDE_CODE_THEMES.map((theme) => (
              <ThemePreviewCard
                key={theme.id}
                theme={theme}
                isDark={isDark}
                active={settings.codeTheme === theme.id}
                onSelect={() => updateSettings({ codeTheme: theme.id })}
              />
            ))}
          </div>
        </div>

        <div className="border-t border-border/50 px-4 py-3.5">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Font size
            </p>
            <span className="rounded-md border border-border/60 bg-background/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground">
              {settings.fontSize}px
            </span>
          </div>
          <Slider
            value={[settings.fontSize]}
            min={IDE_FONT_SIZE_MIN}
            max={IDE_FONT_SIZE_MAX}
            step={0.5}
            onValueChange={(values) => {
              if (typeof values[0] === "number") {
                updateSettings({ fontSize: values[0] });
              }
            }}
            aria-label="Editor font size"
          />
          <div className="mt-1.5 flex items-center justify-between text-[9px] text-muted-foreground">
            <span>{IDE_FONT_SIZE_MIN}px</span>
            <span>{IDE_FONT_SIZE_MAX}px</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border/50 px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-foreground">Indentation</p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Spaces inserted per tab stop
            </p>
          </div>
          <div className="inline-flex shrink-0 rounded-lg border border-border/60 bg-background/60 p-0.5">
            {TAB_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => updateSettings({ tabSize: size })}
                aria-pressed={settings.tabSize === size}
                className={cn(
                  "min-w-8 rounded-md px-2 py-1 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  settings.tabSize === size
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-primary/10 hover:text-foreground"
                )}
              >
                {size}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-border/50 px-4 py-2">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Editor behavior
          </p>
          <ToggleRow
            label="Word wrap"
            description="Wrap long lines instead of scrolling sideways"
            checked={settings.lineWrapping}
            onCheckedChange={(lineWrapping) =>
              updateSettings({ lineWrapping })
            }
          />
          <ToggleRow
            label="Line numbers"
            description="Show the gutter with line numbers"
            checked={settings.lineNumbers}
            onCheckedChange={(lineNumbers) =>
              updateSettings({ lineNumbers })
            }
          />
          <ToggleRow
            label="Highlight active line"
            description="Emphasize the line where the cursor sits"
            checked={settings.highlightActiveLine}
            onCheckedChange={(highlightActiveLine) =>
              updateSettings({ highlightActiveLine })
            }
          />
          <ToggleRow
            label="Auto-close brackets"
            description="Close brackets and quotes as you type"
            checked={settings.autoCloseBrackets}
            onCheckedChange={(autoCloseBrackets) =>
              updateSettings({ autoCloseBrackets })
            }
          />
          <ToggleRow
            label="Bracket matching"
            description="Highlight the matching bracket at the cursor"
            checked={settings.bracketMatching}
            onCheckedChange={(bracketMatching) =>
              updateSettings({ bracketMatching })
            }
          />
          <ToggleRow
            label="Code folding"
            description="Show fold controls next to line numbers"
            checked={settings.foldGutter}
            onCheckedChange={(foldGutter) =>
              updateSettings({ foldGutter })
            }
          />
        </div>

        <div className="sticky bottom-0 z-10 flex items-center justify-between gap-2 border-t border-border/60 bg-card/95 px-4 py-2.5 backdrop-blur-xl">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            onClick={resetSettings}
          >
            <RotateCcw className="h-3 w-3" />
            Reset defaults
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 px-3 text-[11px]"
            onClick={() => setOpen(false)}
          >
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
