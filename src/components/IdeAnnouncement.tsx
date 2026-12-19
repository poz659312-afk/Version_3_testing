"use client"

import { useEffect, useRef, useState } from "react"
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react"
import Link from "next/link"
import { Pacifico } from "next/font/google"
import {
  ArrowRight,
  Braces,
  Check,
  Cloud,
  Code2,
  NotebookTabs,
  Share2,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import "./ide-announcement.css"

const pacifico = Pacifico({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-pacifico",
  display: "swap",
})

type FeatureChip = {
  label: string
  icon: LucideIcon
}

const FEATURE_CHIPS: FeatureChip[] = [
  { label: "Python 3.12 runtime", icon: Code2 },
  { label: "Jupyter notebooks", icon: NotebookTabs },
  { label: "Java · C++ · R · JS", icon: Braces },
  { label: "Cloud save & share", icon: Cloud },
]

const LINE_NUMBERS = [1, 2, 3, 4, 5]
const LINE_DELAYS = ["0.25s", "0.6s", "0.95s", "1.3s", "1.65s"]

const OUTPUT_BARS = [26, 15, 38, 20, 31, 12, 24]

function readCalmPreference(motionQuery: MediaQueryList): boolean {
  if (motionQuery.matches) return true
  try {
    if (localStorage.getItem("chameleon_bg_animation") === "false") return true
    if (localStorage.getItem("chameleon_perf_mode") === "power-save") return true
  } catch {
    return false
  }
  return false
}

export default function IdeAnnouncement() {
  const sectionRef = useRef<HTMLElement>(null)
  const frameRef = useRef<number | null>(null)
  const calmRef = useRef(false)
  const [inView, setInView] = useState(false)
  const [calm, setCalm] = useState(false)

  useEffect(() => {
    calmRef.current = calm
  }, [calm])

  useEffect(() => {
    const node = sectionRef.current
    if (!node) return
    if (typeof IntersectionObserver === "undefined") {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)")
    const sync = () => setCalm(readCalmPreference(motionQuery))
    sync()
    motionQuery.addEventListener("change", sync)
    window.addEventListener("chameleon_visual_settings_changed", sync)
    window.addEventListener("storage", sync)
    return () => {
      motionQuery.removeEventListener("change", sync)
      window.removeEventListener("chameleon_visual_settings_changed", sync)
      window.removeEventListener("storage", sync)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    }
  }, [])

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (calmRef.current || event.pointerType === "touch") return
    const node = sectionRef.current
    if (!node) return
    const pointX = event.clientX
    const pointY = event.clientY
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null
      const rect = node.getBoundingClientRect()
      node.style.setProperty("--spot-x", `${pointX - rect.left}px`)
      node.style.setProperty("--spot-y", `${pointY - rect.top}px`)
    })
  }

  return (
    <section
      ref={sectionRef}
      aria-labelledby="ide-announcement-title"
      onPointerMove={handlePointerMove}
      className={cn(
        "ide-announcement w-full py-16 sm:py-20 md:py-28",
        inView && "is-inview",
        calm && "is-calm"
      )}
    >
      <div className="ide-announcement__grid" aria-hidden="true" />
      <div
        className="ide-announcement__aurora ide-announcement__aurora--one"
        aria-hidden="true"
      />
      <div
        className="ide-announcement__aurora ide-announcement__aurora--two"
        aria-hidden="true"
      />
      <div className="ide-announcement__spotlight" aria-hidden="true" />
      <div className="ide-announcement__beam" aria-hidden="true" />

      <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-14 px-4 sm:px-6 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:gap-12 lg:px-8">
        <div className="relative">
          <div
            className="ide-announcement__reveal"
            style={{ "--reveal-delay": "0ms" } as CSSProperties}
          >
            <span className="inline-flex items-center gap-2.5 rounded-full border border-border/70 bg-background/60 py-1.5 pl-3 pr-2 text-xs font-medium text-foreground backdrop-blur">
              <span className="inline-flex items-center gap-2">
                <span className="ide-announcement__pulse" aria-hidden="true" />
                <span className="font-semibold tracking-wide">New</span>
              </span>
              <span className="h-3.5 w-px bg-border" aria-hidden="true" />
              <span className="text-muted-foreground">Chameleon IDE</span>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                v1.0
              </span>
            </span>
          </div>

          <h2
            id="ide-announcement-title"
            className="ide-announcement__reveal mt-6 text-4xl font-extrabold leading-[1.04] tracking-[-0.03em] text-foreground sm:text-5xl lg:text-[56px]"
            style={{ "--reveal-delay": "90ms" } as CSSProperties}
          >
            <span className="block">
              Meet{" "}
              <span
                className={cn(
                  "inline-block whitespace-nowrap pb-1 align-baseline text-[1.08em] font-normal leading-[1.05] tracking-normal",
                  pacifico.className
                )}
              >
                Chameleon
              </span>
            </span>
            <span className="ide-announcement__title-accent block w-fit pb-1">
              IDE.
            </span>
          </h2>

          <p
            className="ide-announcement__reveal mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg"
            style={{ "--reveal-delay": "170ms" } as CSSProperties}
          >
            Write Python, JavaScript, Java, C++, R and Jupyter notebooks in one
            workspace. Run code instantly in your browser, keep files in the
            cloud, and share them with a single link — no setup required.
          </p>

          <ul className="mt-7 flex flex-wrap gap-2.5">
            {FEATURE_CHIPS.map((chip, index) => (
              <li
                key={chip.label}
                className="ide-announcement__reveal"
                style={
                  {
                    "--reveal-delay": `${250 + index * 70}ms`,
                  } as CSSProperties
                }
              >
                <span className="ide-announcement__chip inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/55 px-3.5 py-2 text-[13px] font-medium text-foreground/90 backdrop-blur">
                  <chip.icon
                    className="size-4 text-primary"
                    aria-hidden="true"
                  />
                  {chip.label}
                </span>
              </li>
            ))}
          </ul>

          <div
            className="ide-announcement__reveal mt-8 flex flex-wrap items-center gap-x-5 gap-y-3"
            style={{ "--reveal-delay": "540ms" } as CSSProperties}
          >
            <Button
              asChild
              size="lg"
              className="ide-announcement__cta group h-12 px-7 text-[15px] font-semibold"
            >
              <Link href="/ide">
                Launch Chameleon IDE
                <ArrowRight
                  className="transition-transform duration-300 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            </Button>
            <span className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
              <Check className="size-4 text-primary" aria-hidden="true" />
              Included with your Chameleon account
            </span>
          </div>
        </div>

        <div
          className="ide-announcement__stage ide-announcement__reveal"
          style={{ "--reveal-delay": "220ms" } as CSSProperties}
        >
          <div
            className="ide-float ide-float--share"
            aria-hidden="true"
            style={{ "--float-delay": "3.2s" } as CSSProperties}
          >
            <Share2 aria-hidden="true" />
            Share link copied
          </div>
          <div
            className="ide-float ide-float--save"
            aria-hidden="true"
            style={{ "--float-delay": "4.1s" } as CSSProperties}
          >
            <Cloud aria-hidden="true" />
            Saved to cloud
          </div>

          <div
            className="ide-announcement__window"
            role="img"
            aria-label="Preview of Chameleon IDE running a Python notebook cell with live output and a bar chart"
          >
            <div className="ide-announcement__bar">
              <span className="ide-window-dots">
                <span />
                <span />
                <span />
              </span>
              <span className="ide-window-tab">
                <span className="ide-window-tab-dot" />
                welcome.ipynb
              </span>
              <span className="ide-window-kernel">
                <span className="ide-kernel-dot" />
                Kernel ready
              </span>
            </div>

            <div className="ide-announcement__editor">
              <div className="ide-window-gutter">
                {LINE_NUMBERS.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </div>
              <div className="ide-window-code">
                <span
                  className="ide-code-line"
                  style={{ "--line-delay": LINE_DELAYS[0] } as CSSProperties}
                >
                  <span className="tok-kw">import</span>{" "}
                  <span className="tok-var">numpy</span>{" "}
                  <span className="tok-kw">as</span>{" "}
                  <span className="tok-var">np</span>
                </span>
                <span
                  className="ide-code-line"
                  style={{ "--line-delay": LINE_DELAYS[1] } as CSSProperties}
                />
                <span
                  className="ide-code-line"
                  style={{ "--line-delay": LINE_DELAYS[2] } as CSSProperties}
                >
                  <span className="tok-var">data</span>{" "}
                  <span className="tok-op">=</span>{" "}
                  <span className="tok-var">np</span>
                  <span className="tok-op">.</span>
                  <span className="tok-fn">random</span>
                  <span className="tok-op">.</span>
                  <span className="tok-fn">randn</span>
                  <span className="tok-op">(</span>
                  <span className="tok-num">5</span>
                  <span className="tok-op">)</span>
                </span>
                <span
                  className="ide-code-line"
                  style={{ "--line-delay": LINE_DELAYS[3] } as CSSProperties}
                >
                  <span className="tok-fn">print</span>
                  <span className="tok-op">(</span>
                  <span className="tok-str">&quot;Hello, Chameleon!&quot;</span>
                  <span className="tok-op">)</span>
                </span>
                <span
                  className="ide-code-line"
                  style={{ "--line-delay": LINE_DELAYS[4] } as CSSProperties}
                >
                  <span className="tok-fn">print</span>
                  <span className="tok-op">(</span>
                  <span className="tok-var">data</span>
                  <span className="tok-op">.</span>
                  <span className="tok-fn">round</span>
                  <span className="tok-op">(</span>
                  <span className="tok-num">2</span>
                  <span className="tok-op">)</span>
                  <span className="tok-op">)</span>
                </span>
              </div>
            </div>

            <div className="ide-announcement__output">
              <div className="ide-announcement__output-head">
                <span>Output [1]</span>
                <span className="ide-announcement__output-time">0.42s</span>
              </div>
              <div className="ide-announcement__output-body">
                <pre className="ide-announcement__output-text">
                  <span className="out-ok">Hello, Chameleon!</span>
                  {"\n"}[ 0.82 -0.13  1.47 -0.91  0.24 ]
                </pre>
                <div className="ide-output-bars">
                  {OUTPUT_BARS.map((height, index) => (
                    <span
                      key={index}
                      className={cn(
                        "ide-output-bar",
                        index % 2 === 0
                          ? "ide-output-bar--up"
                          : "ide-output-bar--down"
                      )}
                      style={
                        {
                          "--bar-h": height,
                          "--bar-delay": `${index * 70}ms`,
                        } as CSSProperties
                      }
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="ide-announcement__window-footer">
              <span>Python 3.12</span>
              <span>UTF-8</span>
              <span className="is-ready">● All systems go</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
