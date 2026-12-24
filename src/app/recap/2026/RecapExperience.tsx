'use client'

import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Pacifico } from 'next/font/google'
import { AnimatePresence, motion, useAnimationControls, useReducedMotion, type Variants } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarDays,
  Code2,
  Download,
  Flame,
  HeartHandshake,
  Home,
  MoonStar,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import type { RecapData } from '@/lib/recap-2026'

const pacifico = Pacifico({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-pacifico',
  display: 'swap',
})

const sceneThemes = [
  'from-[#171106] via-[#3a2703] to-[#090909]',
  'from-[#07151d] via-[#073b4c] to-[#090909]',
  'from-[#160b24] via-[#3b145f] to-[#090909]',
  'from-[#071a12] via-[#064e3b] to-[#090909]',
  'from-[#1d0b16] via-[#5b1237] to-[#090909]',
  'from-[#0b1226] via-[#173a7a] to-[#090909]',
  'from-[#211103] via-[#7c2d12] to-[#090909]',
  'from-[#191104] via-[#713f12] to-[#090909]',
  'from-[#111111] via-[#3f3003] to-black',
]

const accentClasses = [
  'text-amber-300', 'text-cyan-300', 'text-violet-300', 'text-emerald-300',
  'text-pink-300', 'text-sky-300', 'text-orange-300', 'text-yellow-300', 'text-amber-300',
]

const PauseContext = createContext(false)
const EASE_OUT = [0.22, 1, 0.36, 1] as const

const sceneVariants: Variants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction * 76,
    y: 18,
    scale: 0.974,
    rotateY: direction * -4,
    filter: 'blur(6px)',
  }),
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    rotateY: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.58, ease: EASE_OUT },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -58,
    y: -14,
    scale: 0.986,
    rotateY: direction * 2.5,
    filter: 'blur(5px)',
    transition: { duration: 0.24, ease: [0.4, 0, 1, 1] },
  }),
}

const recapAnimationCss = `
  .recap-reveal {
    animation: recap-rise 0.72s cubic-bezier(0.22, 1, 0.36, 1) backwards;
    animation-delay: var(--d, 0ms);
  }
  .recap-stagger > * {
    animation-delay: calc(var(--d, 0ms) + var(--i, 0) * 72ms);
  }
  .recap-stagger > *:nth-child(1) { --i: 0; }
  .recap-stagger > *:nth-child(2) { --i: 1; }
  .recap-stagger > *:nth-child(3) { --i: 2; }
  .recap-stagger > *:nth-child(4) { --i: 3; }
  .recap-stagger > *:nth-child(5) { --i: 4; }
  .recap-stagger > *:nth-child(6) { --i: 5; }
  .recap-stagger > *:nth-child(7) { --i: 6; }
  .recap-stagger > *:nth-child(8) { --i: 7; }
  @keyframes recap-rise {
    from { opacity: 0; transform: translate3d(0, 20px, 0) scale(0.985); filter: blur(2px); }
    to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0); }
  }
  .recap-cell {
    animation: recap-cell-in 0.52s cubic-bezier(0.22, 1, 0.36, 1) backwards;
    animation-delay: var(--d, 0ms);
    contain: layout paint;
  }
  @keyframes recap-cell-in {
    from { opacity: 0; transform: scale(0.25); }
    62% { opacity: 1; transform: scale(1.18); }
    to { opacity: 1; transform: scale(1); }
  }
  .recap-bar {
    transform-origin: 50% 100%;
    animation: recap-bar-in 0.82s cubic-bezier(0.22, 1, 0.36, 1) backwards;
    animation-delay: var(--d, 0ms);
  }
  @keyframes recap-bar-in {
    from { transform: scaleY(0.025); opacity: 0.35; }
    to { transform: scaleY(var(--bar-scale, 1)); opacity: 1; }
  }
  .recap-confetti-piece {
    animation: recap-confetti-fall var(--duration, 2.8s) cubic-bezier(0.22, 0.61, 0.36, 1) forwards;
    animation-delay: var(--d, 0ms);
    opacity: 0;
    will-change: transform, opacity;
  }
  @keyframes recap-confetti-fall {
    0% { opacity: 0; transform: translate3d(0, -4dvh, 0) rotate(0deg); }
    9% { opacity: 1; }
    82% { opacity: 1; }
    100% { opacity: 0; transform: translate3d(var(--drift, 0px), 108dvh, 0) rotate(var(--spin, 540deg)); }
  }
  .recap-orb-a { animation: recap-orb-a 11s ease-in-out infinite alternate; }
  .recap-orb-b { animation: recap-orb-b 14s ease-in-out infinite alternate; }
  @keyframes recap-orb-a {
    from { transform: translate3d(-2%, -1%, 0) scale(1); }
    to { transform: translate3d(9%, 7%, 0) scale(1.12); }
  }
  @keyframes recap-orb-b {
    from { transform: translate3d(3%, 2%, 0) scale(1.08); }
    to { transform: translate3d(-8%, -6%, 0) scale(0.96); }
  }
  .recap-grid-drift { animation: recap-grid-drift 18s ease-in-out infinite alternate; }
  @keyframes recap-grid-drift {
    from { transform: translate3d(0, 0, 0); }
    to { transform: translate3d(-26px, -26px, 0); }
  }
  .recap-final-float { animation: recap-final-float 6.5s ease-in-out infinite; }
  @keyframes recap-final-float {
    0%, 100% { transform: translate3d(0, 0, 0) rotate(-0.35deg); }
    50% { transform: translate3d(0, -9px, 0) rotate(0.35deg); }
  }
  .recap-card-shine { animation: recap-card-shine 4.8s ease-in-out infinite; }
  @keyframes recap-card-shine {
    0%, 58% { transform: translateX(-180%) skewX(-18deg); opacity: 0; }
    68% { opacity: 0.55; }
    88%, 100% { transform: translateX(240%) skewX(-18deg); opacity: 0; }
  }
  .recap-pulse-ring { animation: recap-pulse-ring 2.4s ease-out infinite; }
  @keyframes recap-pulse-ring {
    from { opacity: 0.55; transform: scale(0.92); }
    to { opacity: 0; transform: scale(1.45); }
  }
  .recap-paused .recap-reveal,
  .recap-paused .recap-css-anim {
    animation-play-state: paused !important;
  }
  @media (prefers-reduced-motion: reduce) {
    .recap-reveal,
    .recap-css-anim {
      animation: none !important;
    }
  }
`

function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US')
}

function formatPercent(value: number): string {
  if (value > 0 && value < 0.01) return '<0.01%'
  return `${value.toFixed(value < 1 ? 2 : 1)}%`
}

function AnimatedNumber({
  value,
  suffix = '',
  delay = 0,
}: {
  value: number
  suffix?: string
  delay?: number
}) {
  const reduceMotion = useReducedMotion()
  const paused = useContext(PauseContext)
  const [display, setDisplay] = useState(reduceMotion ? value : 0)
  const progressRef = useRef(reduceMotion ? 1 : 0)

  useEffect(() => {
    progressRef.current = reduceMotion ? 1 : 0
    setDisplay(reduceMotion ? value : 0)
  }, [reduceMotion, value])

  useEffect(() => {
    if (reduceMotion || paused || progressRef.current >= 1) return
    let frame = 0
    const duration = value >= 10000 ? 1450 : value >= 1000 ? 1250 : 1050
    const started = performance.now() - progressRef.current * duration + (progressRef.current === 0 ? delay : 0)
    const tick = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - started) / duration))
      progressRef.current = progress
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress)
      setDisplay(value * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [delay, paused, reduceMotion, value])

  return (
    <span className="tabular-nums [font-variant-numeric:tabular-nums]">
      {formatNumber(display)}{suffix}
    </span>
  )
}

function Reveal({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
}) {
  return (
    <div
      className={`recap-reveal ${className}`}
      style={{ '--d': `${delay}ms` } as React.CSSProperties}
    >
      {children}
    </div>
  )
}

/**
 * Pacifico is a connected script, so the reveal is a continuous diagonal
 * ink mask across the whole phrase rather than per-letter splitting. A
 * glowing pen tip rides the mask edge and an SVG flourish strokes in after
 * the final letter. The complete phrase is exposed once to assistive tech;
 * every visual duplicate is aria-hidden.
 */
function HandwrittenText({
  text,
  className = '',
  inkClassName = '',
  delay = 0,
  duration = 1.15,
  underline = false,
  pen = true,
  ariaHidden = false,
}: {
  text: string
  className?: string
  inkClassName?: string
  delay?: number
  duration?: number
  underline?: boolean
  pen?: boolean
  ariaHidden?: boolean
}) {
  const reduceMotion = useReducedMotion()
  const paused = useContext(PauseContext)
  const controls = useAnimationControls()

  useEffect(() => {
    if (reduceMotion) {
      controls.set('show')
      return
    }
    if (paused) {
      controls.stop()
      return
    }
    void controls.start('show')
  }, [controls, paused, reduceMotion])

  const inkVariants: Variants = {
    hidden: {
      clipPath: 'polygon(0% -12%, 0% -12%, -9% 112%, 0% 112%)',
      opacity: 0.25,
      rotate: -0.7,
      filter: 'blur(1.2px)',
    },
    show: {
      clipPath: 'polygon(0% -12%, 112% -12%, 103% 112%, 0% 112%)',
      opacity: 1,
      rotate: 0,
      filter: 'blur(0px)',
      transition: {
        duration: reduceMotion ? 0 : duration,
        delay: reduceMotion ? 0 : delay,
        ease: [0.45, 0.05, 0.25, 1],
      },
    },
  }

  const penVariants: Variants = {
    hidden: { left: '0%', y: 2, opacity: 0, scale: 0.6 },
    show: {
      left: ['0%', '22%', '47%', '72%', '100%'],
      y: [2, -5, 3, -3, 0],
      opacity: [0, 1, 1, 1, 0],
      scale: [0.6, 1, 0.9, 1, 0.45],
      transition: {
        duration: reduceMotion ? 0 : duration,
        delay: reduceMotion ? 0 : delay,
        ease: [0.45, 0.05, 0.25, 1],
        times: [0, 0.24, 0.5, 0.76, 1],
      },
    },
  }

  const flourishVariants: Variants = {
    hidden: { pathLength: 0, opacity: 0 },
    show: {
      pathLength: 1,
      opacity: 1,
      transition: {
        duration: reduceMotion ? 0 : 0.55,
        delay: reduceMotion ? 0 : delay + duration * 0.82,
        ease: EASE_OUT,
      },
    },
  }

  return (
    <span
      {...(ariaHidden ? { 'aria-hidden': true } : { role: 'img', 'aria-label': text })}
      className={`relative inline-block max-w-full align-baseline ${pacifico.className} ${className}`}
    >
      <span aria-hidden="true" className="invisible whitespace-nowrap">{text}</span>
      <motion.span
        aria-hidden="true"
        variants={inkVariants}
        initial={reduceMotion ? 'show' : 'hidden'}
        animate={controls}
        className={`absolute inset-0 whitespace-nowrap will-change-[clip-path,transform,filter] ${inkClassName}`}
      >
        {text}
      </motion.span>
      {pen && !reduceMotion ? (
        <motion.span
          aria-hidden="true"
          variants={penVariants}
          initial="hidden"
          animate={controls}
          className="pointer-events-none absolute top-[58%] z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            backgroundColor: 'currentColor',
            boxShadow: '0 0 8px currentColor, 0 0 22px currentColor, -18px 2px 18px currentColor',
          }}
        >
          <span className="absolute right-full top-1/2 h-px w-9 -translate-y-1/2 bg-gradient-to-l from-current to-transparent opacity-70" />
        </motion.span>
      ) : null}
      {underline ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 12"
          preserveAspectRatio="none"
          className="absolute -bottom-[0.16em] left-[1%] h-[0.22em] w-[102%] overflow-visible"
        >
          <motion.path
            d="M1 8 C 22 2, 42 11, 64 6 S 91 2, 99 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            variants={flourishVariants}
            initial={reduceMotion ? 'show' : 'hidden'}
            animate={controls}
            style={{ filter: 'drop-shadow(0 0 5px currentColor)' }}
          />
        </svg>
      ) : null}
    </span>
  )
}

function SceneKicker({
  phrase,
  accent,
  delay = 0.08,
}: {
  phrase: string
  accent: string
  delay?: number
}) {
  return (
    <div className="flex items-center gap-3 sm:gap-4">
      <motion.span
        aria-hidden="true"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{ duration: 0.65, delay, ease: EASE_OUT }}
        className={`h-px w-8 origin-left bg-current sm:w-12 ${accent}`}
      />
      <HandwrittenText
        text={phrase}
        delay={delay + 0.08}
        duration={0.95}
        underline
        className={`text-3xl leading-tight sm:text-4xl ${accent}`}
      />
    </div>
  )
}

function StatCard({ label, value, detail }: { label: string; value: React.ReactNode; detail?: string }) {
  return (
    <div className="recap-reveal group relative overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br from-white/[0.11] to-white/[0.045] p-4 shadow-lg shadow-black/20 backdrop-blur-md transition-[transform,border-color,background-color] duration-300 hover:-translate-y-1 hover:border-white/30 hover:bg-white/[0.12] active:scale-[0.985] sm:p-5">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -translate-x-[180%] skew-x-[-18deg] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[340%]"
      />
      <p className="relative text-[11px] font-black uppercase tracking-[0.18em] text-white/55">{label}</p>
      <p className="relative mt-2 text-3xl font-black tracking-tight text-white tabular-nums sm:text-4xl">{value}</p>
      {detail ? <p className="relative mt-1 text-sm leading-relaxed text-white/65">{detail}</p> : null}
    </div>
  )
}

const Heatmap = memo(function Heatmap({
  days,
  activeDays,
}: {
  days: Array<{ date: string; count: number }>
  activeDays: number
}) {
  const max = Math.max(...days.map((day) => day.count), 1)
  return (
    <div
      className="grid grid-flow-col grid-rows-7 gap-[3px]"
      role="img"
      aria-label={`Activity heatmap with ${activeDays} active days in 2026`}
    >
      {days.map((day, dayIndex) => {
        const intensity = day.count / max
        const column = Math.floor(dayIndex / 7)
        const row = dayIndex % 7
        return (
          <span
            key={day.date}
            title={`${day.date}: ${day.count} events`}
            className="recap-cell recap-css-anim aspect-square min-w-0 rounded-[2px]"
            style={{
              '--d': `${Math.min(680, column * 11 + row * 18)}ms`,
              backgroundColor: day.count === 0
                ? 'rgba(255,255,255,0.07)'
                : `rgba(${Math.round(52 + intensity * 198)}, ${Math.round(211 - intensity * 7)}, ${Math.round(153 - intensity * 132)}, ${0.35 + intensity * 0.65})`,
              boxShadow: intensity > 0.72 ? '0 0 7px rgba(250,204,21,0.55)' : undefined,
            } as React.CSSProperties}
          />
        )
      })}
    </div>
  )
})

function Confetti({ active, delay = 0.45 }: { active: boolean; delay?: number }) {
  const reduceMotion = useReducedMotion()
  const [done, setDone] = useState(false)
  const pieces = useMemo(
    () => Array.from({ length: 42 }, (_, index) => ({
      left: (index * 37 + 11) % 100,
      delay: delay + (index % 14) * 0.055,
      duration: 2.35 + (index % 7) * 0.2,
      drift: ((index * 29) % 121) - 60,
      spin: 420 + ((index * 53) % 420),
      color: ['#facc15', '#22d3ee', '#a78bfa', '#34d399', '#fb7185'][index % 5],
      round: index % 4 === 0,
      width: index % 3 === 0 ? 7 : 5,
      height: index % 3 === 0 ? 7 : 11,
    })),
    [delay],
  )

  useEffect(() => {
    if (!active) return
    setDone(false)
    const timer = window.setTimeout(() => setDone(true), (delay + 4.4) * 1000)
    return () => window.clearTimeout(timer)
  }, [active, delay])

  if (!active || reduceMotion || done) return null
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((piece, index) => (
        <span
          key={index}
          className={`recap-confetti-piece recap-css-anim absolute top-0 ${piece.round ? 'rounded-full' : 'rounded-[2px]'}`}
          style={{
            left: `${piece.left}%`,
            width: piece.width,
            height: piece.height,
            backgroundColor: piece.color,
            '--d': `${piece.delay}s`,
            '--duration': `${piece.duration}s`,
            '--drift': `${piece.drift}px`,
            '--spin': `${piece.spin}deg`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  )
}

function AmbientBackground({ theme, index, direction }: { theme: string; index: number; direction: number }) {
  const reduceMotion = useReducedMotion()
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-black">
      <AnimatePresence initial={false}>
        <motion.div
          key={theme}
          initial={{ opacity: 0, scale: 1.035 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.75, ease: EASE_OUT }}
          className={`absolute inset-0 bg-gradient-to-br ${theme}`}
        />
      </AnimatePresence>
      <motion.div
        animate={reduceMotion ? undefined : { x: direction * -10, y: index % 2 ? -6 : 6 }}
        transition={{ type: 'spring', stiffness: 55, damping: 18, mass: 0.8 }}
        className="absolute -inset-12"
      >
        <div className="recap-grid-drift recap-css-anim absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.13)_1px,transparent_1px)] [background-size:26px_26px] opacity-25" />
      </motion.div>
      <div className="recap-orb-a recap-css-anim absolute -left-36 top-[-14%] h-96 w-96 rounded-full bg-[radial-gradient(circle,rgba(250,204,21,0.28)_0%,rgba(250,204,21,0.1)_42%,transparent_70%)]" />
      <div className="recap-orb-b recap-css-anim absolute bottom-[-24%] right-[-12%] h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,rgba(52,211,153,0.22)_0%,rgba(52,211,153,0.08)_45%,transparent_72%)]" />
      <div
        className="absolute inset-0 opacity-[0.035] mix-blend-overlay"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.72'/%3E%3C/svg%3E")`,
        }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_42%,rgba(0,0,0,0.42)_100%)]" />
    </div>
  )
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3,
) {
  const words = text.split(' ')
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line)
      line = word
      if (lines.length === maxLines) break
    } else {
      line = test
    }
  }
  if (line && lines.length < maxLines) lines.push(line)
  lines.forEach((item, index) => ctx.fillText(item, x, y + index * lineHeight))
  return y + lines.length * lineHeight
}

function getFinalStats(data: RecapData): Array<[string, string]> {
  const communityActions = data.community.messages + data.builder.ideFiles + data.builder.summariesPublished
  return [
    data.quiz.attempts > 0
      ? [formatNumber(data.quiz.attempts), 'quiz attempts']
      : [formatNumber(data.user.daysOnChameleon), 'days on Chameleon'],
    data.quiz.questionsAttempted > 0
      ? [formatNumber(data.quiz.questionsAttempted), 'questions faced']
      : [formatNumber(data.rhythm.activeDays), 'active days'],
    [formatNumber(Math.max(data.rhythm.activeDays, 1)), 'active days'],
    communityActions > 0
      ? [formatNumber(communityActions), 'community + creator actions']
      : data.user.coins > 0
        ? [formatNumber(data.user.coins), 'coins earned']
        : [formatNumber(data.user.daysOnChameleon), 'days on Chameleon'],
  ]
}

async function createShareCard(data: RecapData): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1920
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available')

  try {
    await document.fonts.ready
  } catch {
    // Canvas can still render with fallback fonts.
  }

  const gradient = ctx.createLinearGradient(0, 0, 1080, 1920)
  gradient.addColorStop(0, '#171106')
  gradient.addColorStop(0.48, '#713f12')
  gradient.addColorStop(1, '#050505')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 1080, 1920)

  const glow = ctx.createRadialGradient(850, 260, 40, 850, 260, 560)
  glow.addColorStop(0, 'rgba(250,204,21,0.55)')
  glow.addColorStop(1, 'rgba(250,204,21,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 1080, 1100)

  ctx.textAlign = 'center'
  ctx.fillStyle = '#facc15'
  ctx.font = '92px Pacifico, cursive'
  ctx.fillText('Chameleon', 540, 190)
  ctx.fillStyle = 'rgba(255,255,255,0.72)'
  ctx.font = '700 34px Rubik, Arial, sans-serif'
  ctx.fillText('WRAPPED 2026 · YOUR YEAR IN COLOR', 540, 260)

  ctx.fillStyle = '#ffffff'
  ctx.font = '900 76px Rubik, Arial, sans-serif'
  wrapCanvasText(ctx, data.user.name, 540, 430, 880, 88, 2)
  ctx.fillStyle = '#fde68a'
  ctx.font = '900 64px Rubik, Arial, sans-serif'
  wrapCanvasText(ctx, data.persona.title, 540, 650, 900, 76, 2)
  ctx.fillStyle = 'rgba(255,255,255,0.78)'
  ctx.font = '400 38px Rubik, Arial, sans-serif'
  wrapCanvasText(ctx, data.persona.description, 540, 830, 860, 52, 3)

  const stats = getFinalStats(data)
  stats.forEach(([value, label], index) => {
    const x = index % 2 === 0 ? 285 : 795
    const y = index < 2 ? 1120 : 1390
    ctx.fillStyle = 'rgba(255,255,255,0.09)'
    ctx.beginPath()
    ctx.roundRect(x - 220, y - 105, 440, 220, 42)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = '900 72px Rubik, Arial, sans-serif'
    ctx.fillText(value, x, y)
    ctx.fillStyle = 'rgba(255,255,255,0.68)'
    ctx.font = '700 29px Rubik, Arial, sans-serif'
    wrapCanvasText(ctx, label.toUpperCase(), x, y + 58, 380, 36, 2)
  })

  ctx.fillStyle = '#facc15'
  ctx.font = '900 42px Rubik, Arial, sans-serif'
  ctx.fillText('You helped Chameleon grow.', 540, 1685)
  ctx.fillStyle = 'rgba(255,255,255,0.62)'
  ctx.font = '600 30px Rubik, Arial, sans-serif'
  ctx.fillText(data.mode === 'real' ? 'chameleon-nu.vercel.app/recap/2026' : 'Demo preview · Chameleon Wrapped 2026', 540, 1765)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not create image')), 'image/png')
  })
}

export default function RecapExperience({
  data,
  initialScene = 0,
}: {
  data: RecapData
  initialScene?: number
}) {
  const reduceMotion = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  const [paused, setPaused] = useState(false)
  const [shareStatus, setShareStatus] = useState('')
  const touchStart = useRef<{ x: number; y: number; time: number } | null>(null)
  const holdTimer = useRef<number | null>(null)
  const holdPausedRef = useRef(false)
  const elapsedRef = useRef(0)
  const progressFillRef = useRef<HTMLSpanElement | null>(null)
  const sceneDuration = 8000

  const scenes = useMemo(() => {
    const list: Array<{ id: string; label: string }> = [
      { id: 'opening', label: 'Opening' },
    ]
    if (data.quiz.attempts > 0) list.push({ id: 'quiz', label: 'Quiz journey' })
    if (data.rhythm.totalActivityEvents > 1) list.push({ id: 'rhythm', label: 'Growth and rhythm' })
    if (data.rhythm.totalActivityEvents > 0) list.push({ id: 'heatmap', label: 'Year heatmap' })
    if (
      data.community.spacesJoined || data.community.messages || data.community.fellowStudents
    ) list.push({ id: 'community', label: 'Community' })
    if (
      data.builder.ideFiles || data.builder.summariesPublished || data.builder.reportsSubmitted
    ) list.push({ id: 'builder', label: 'Builder and creator' })
    list.push(
      { id: 'persona', label: 'Your persona' },
      { id: 'impact', label: 'Your impact' },
      { id: 'final', label: 'Share your year' },
    )
    return list
  }, [data])

  useEffect(() => {
    setIndex(Math.max(0, Math.min(initialScene, scenes.length - 1)))
  }, [initialScene, scenes.length])

  const goTo = useCallback((next: number) => {
    const target = Math.max(0, Math.min(next, scenes.length - 1))
    setDirection(target >= index ? 1 : -1)
    elapsedRef.current = 0
    if (progressFillRef.current) progressFillRef.current.style.transform = 'scaleX(0)'
    setIndex(target)
  }, [index, scenes.length])

  const next = useCallback(() => goTo(index + 1), [goTo, index])
  const previous = useCallback(() => goTo(index - 1), [goTo, index])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight' || event.key === ' ') {
        event.preventDefault()
        next()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        previous()
      } else if (event.key.toLowerCase() === 'p') {
        setPaused((value) => !value)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [next, previous])

  // Progress is written directly to the active segment with rAF. This keeps
  // the story buttery without re-rendering the whole scene ten times a second.
  useEffect(() => {
    if (paused || reduceMotion || index >= scenes.length - 1) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      elapsedRef.current += now - last
      last = now
      const progress = Math.min(1, elapsedRef.current / sceneDuration)
      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleX(${progress})`
      }
      if (progress >= 1) {
        goTo(index + 1)
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [goTo, index, paused, reduceMotion, scenes.length])

  const scene = scenes[index]
  const accent = accentClasses[index % accentClasses.length]
  const theme = sceneThemes[index % sceneThemes.length]
  const joinedLabel = data.user.joinedAt
    ? new Intl.DateTimeFormat('en-GB', {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo',
      }).format(new Date(data.user.joinedAt))
    : '2026'

  const downloadCard = async () => {
    setShareStatus('Creating your 1080 × 1920 card…')
    try {
      const blob = await createShareCard(data)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'chameleon-wrapped-2026.png'
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setShareStatus('Your share card is downloaded.')
    } catch {
      setShareStatus('The card could not be created in this browser.')
    }
  }

  const shareCard = async () => {
    setShareStatus('Preparing your share card…')
    try {
      const blob = await createShareCard(data)
      const file = new File([blob], 'chameleon-wrapped-2026.png', { type: 'image/png' })
      const shareData = {
        title: 'My Chameleon Wrapped 2026',
        text: `I was a ${data.persona.title} on Chameleon in 2026.`,
        files: [file],
      }
      if (navigator.canShare?.(shareData)) {
        await navigator.share(shareData)
        setShareStatus('Shared. Your color is out in the world.')
      } else if (navigator.share) {
        await navigator.share({
          title: shareData.title,
          text: shareData.text,
          url: `${window.location.origin}/recap/2026`,
        })
        setShareStatus('Shared. Download the card if you want the full artwork.')
      } else {
        await navigator.clipboard.writeText(`${window.location.origin}/recap/2026`)
        setShareStatus('Link copied. Download the card to share the artwork.')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setShareStatus('')
      } else {
        setShareStatus('Sharing was not available here. Try Download PNG.')
      }
    }
  }

  const renderScene = () => {
    switch (scene.id) {
      case 'opening':
        return (
          <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, scale: 0.72, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 190, damping: 17, mass: 0.75, delay: 0.05 }}
              className="relative mb-5 sm:mb-7"
            >
              <span aria-hidden="true" className="recap-pulse-ring recap-css-anim absolute inset-0 rounded-full border border-amber-300/60" />
              {data.user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={data.user.avatarUrl} alt="" className="relative h-20 w-20 rounded-full border-4 border-amber-300/70 object-cover shadow-[0_0_60px_rgba(250,204,21,0.35)] sm:h-24 sm:w-24" />
              ) : (
                <div className="relative flex h-20 w-20 items-center justify-center rounded-full border border-amber-300/50 bg-amber-300/15 text-4xl font-black text-amber-200 shadow-[0_0_60px_rgba(250,204,21,0.3)] sm:h-24 sm:w-24">
                  {data.user.name.slice(0, 1).toUpperCase()}
                </div>
              )}
            </motion.div>
            <div className="flex flex-col items-center">
              <HandwrittenText
                text="Chameleon"
                delay={0.28}
                duration={1.15}
                underline
                className="text-5xl leading-tight text-amber-300 sm:text-6xl"
              />
              <Reveal delay={1050}>
                <p className="mt-3 text-[11px] font-black uppercase tracking-[0.38em] text-white/60">
                  Wrapped · 2026
                </p>
              </Reveal>
            </div>
            <h1
              aria-label={`${data.user.name}, your year in color`}
              className="mt-5 text-5xl font-black leading-[0.98] tracking-tight text-white sm:text-7xl lg:text-8xl"
            >
              <Reveal delay={820}>
                <span aria-hidden="true">{data.user.name},</span>
              </Reveal>
              <span aria-hidden="true" className="mt-1 block pb-2">
                <HandwrittenText
                  text="your year in color"
                  delay={1.08}
                  duration={1.35}
                  underline
                  ariaHidden
                  className="text-[0.92em] font-normal leading-tight text-amber-300"
                  inkClassName="bg-gradient-to-r from-amber-200 via-yellow-400 to-emerald-300 bg-clip-text text-transparent"
                />
              </span>
            </h1>
            <Reveal delay={1850}>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/75 sm:mt-7 sm:text-xl">
              You joined on {joinedLabel} and spent <strong className="text-white">{formatNumber(data.user.daysOnChameleon)} days</strong> changing,
              learning, and leaving color behind.
            </p>
            </Reveal>
            <div className="recap-stagger mt-7 flex flex-wrap justify-center gap-3 text-sm font-bold text-white/85 sm:mt-8" style={{ '--d': '2050ms' } as React.CSSProperties}>
              <span className="recap-reveal transition-transform duration-300 hover:-translate-y-0.5 active:scale-95 rounded-full border border-white/20 bg-white/10 px-4 py-2">{data.user.departmentLabel}</span>
              <span className="recap-reveal transition-transform duration-300 hover:-translate-y-0.5 active:scale-95 rounded-full border border-white/20 bg-white/10 px-4 py-2">{data.user.levelLabel}</span>
              {data.user.coins > 0 ? (
                <span className="recap-reveal transition-transform duration-300 hover:-translate-y-0.5 active:scale-95 rounded-full border border-amber-300/30 bg-amber-300/10 px-4 py-2 text-amber-200">
                  {formatNumber(data.user.coins)} coins
                </span>
              ) : null}
            </div>
          </div>
        )
      case 'quiz':
        return (
          <div className="mx-auto w-full max-w-5xl">
            <SceneKicker phrase="Your quiz era" accent={accent} />
            <h2 className="recap-reveal mt-4 max-w-3xl text-4xl font-black leading-tight text-white sm:text-6xl" style={{ '--d': '300ms' } as React.CSSProperties}>
              You faced <span className={accent}><AnimatedNumber value={data.quiz.questionsAttempted} delay={380} /></span> questions.
            </h2>
            <p className="recap-reveal mt-4 max-w-2xl text-lg text-white/70" style={{ '--d': '430ms' } as React.CSSProperties}>
              Across {formatNumber(data.quiz.attempts)} attempts, you estimatedly answered{' '}
              <strong className="text-white">{formatNumber(data.quiz.estimatedCorrect)} correctly</strong>.
            </p>
            <div className="recap-stagger mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" style={{ '--d': '520ms' } as React.CSSProperties}>
              <StatCard label="Average" value={`${data.quiz.averageScore}%`} />
              <StatCard label="Best score" value={`${data.quiz.bestScore}%`} />
              <StatCard label="Mastery" value={<AnimatedNumber value={data.quiz.masteryAttempts} />} detail="Scores of 90% or higher" />
              <StatCard label="Unique quizzes" value={<AnimatedNumber value={data.quiz.uniqueQuizzes} />} detail={`${data.quiz.uniqueSubjects} subjects explored`} />
            </div>
            {data.quiz.strongestSubject ? (
              <div className="recap-reveal mt-5 rounded-3xl border border-cyan-300/25 bg-cyan-300/10 p-5 text-white">
                <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-200">Your strongest color</p>
                <p className="mt-2 text-2xl font-black">{data.quiz.strongestSubject.label}</p>
                <p className="text-white/70">
                  {data.quiz.strongestSubject.averageScore}% average across {data.quiz.strongestSubject.attempts} attempts
                </p>
              </div>
            ) : null}
          </div>
        )
      case 'rhythm':
        return (
          <div className="mx-auto w-full max-w-5xl">
            <SceneKicker phrase="Your rhythm" accent={accent} />
            <h2 className="mt-3 text-3xl font-black leading-tight text-white sm:mt-4 sm:text-6xl">
              You are a <span className={accent}>{data.rhythm.rhythmTitle}</span>.
            </h2>
            {data.quiz.growthPoints !== null && data.quiz.growthPoints > 0 ? (
              <p className="recap-reveal mt-5 max-w-3xl text-xl leading-relaxed text-white/75" style={{ '--d': '430ms' } as React.CSSProperties}>
                Your first five quizzes averaged <strong className="text-white">{data.quiz.firstAverage}%</strong>.
                Your latest five reached <strong className="text-emerald-300">{data.quiz.recentAverage}%</strong> —
                a climb of <strong className="text-white">+{data.quiz.growthPoints} points</strong>.
              </p>
            ) : (
              <p className="recap-reveal mt-5 max-w-3xl text-xl leading-relaxed text-white/75" style={{ '--d': '430ms' } as React.CSSProperties}>
                Your activity found its own tempo, and every return added another layer of color.
              </p>
            )}
            <div className="recap-stagger mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" style={{ '--d': '520ms' } as React.CSSProperties}>
              <StatCard label="Active days" value={<AnimatedNumber value={data.rhythm.activeDays} />} />
              <StatCard label="Longest streak" value={<><AnimatedNumber value={data.rhythm.longestStreak} /> days</>} />
              <StatCard label="Busiest month" value={data.rhythm.busiestMonth?.label || '—'} detail={data.rhythm.busiestMonth ? `${data.rhythm.busiestMonth.count} activity events` : undefined} />
              <StatCard label="Peak hour" value={data.rhythm.peakHourLabel || '—'} detail="Africa/Cairo time" />
            </div>
            <Reveal delay={980}>
            <div className="mt-8 rounded-3xl border border-white/15 bg-black/25 p-5" aria-label="Monthly activity chart">
              <div className="flex h-28 items-end gap-2">
                {data.rhythm.monthlyActivity.map((count, month) => {
                  const max = Math.max(...data.rhythm.monthlyActivity, 1)
                  const scale = Math.max(0.035, count / max)
                  return (
                    <div key={month} className="flex h-full flex-1 items-end">
                      <div
                        className="recap-bar recap-css-anim h-full w-full rounded-t-xl bg-gradient-to-t from-violet-500 via-fuchsia-400 to-amber-300 shadow-[0_0_18px_rgba(167,139,250,0.22)]"
                        style={{
                          '--bar-scale': scale,
                          '--d': `${1050 + month * 45}ms`,
                          transform: `scaleY(${scale})`,
                        } as React.CSSProperties}
                        title={`${count} events`}
                      />
                    </div>
                  )
                })}
              </div>
              <div className="mt-2 flex gap-2" aria-hidden="true">
                {data.rhythm.monthlyActivity.map((_, month) => (
                  <span key={month} className="flex-1 text-center text-[10px] font-bold uppercase text-white/50">
                    {'JFMAMJJASOND'[month]}
                  </span>
                ))}
              </div>
            </div>
            </Reveal>
          </div>
        )
      case 'heatmap':
        return (
          <div className="mx-auto w-full max-w-6xl">
            <SceneKicker phrase="Your brightest days" accent={accent} />
            <h2 className="recap-reveal mt-4 max-w-3xl text-4xl font-black leading-tight text-white sm:text-6xl" style={{ '--d': '300ms' } as React.CSSProperties}>
              This is what showing up looks like.
            </h2>
            <p className="recap-reveal mt-4 text-lg text-white/70" style={{ '--d': '430ms' } as React.CSSProperties}>
              {formatNumber(data.rhythm.totalActivityEvents)} tracked learning and community moments.
              {data.rhythm.busiestDay ? ` Your brightest day was ${data.rhythm.busiestDay.label}.` : ''}
            </p>
            <Reveal delay={620}>
            <div className="mt-8 overflow-hidden rounded-[2rem] border border-white/15 bg-black/35 p-4 shadow-2xl backdrop-blur-md sm:p-6">
              <Heatmap days={data.rhythm.heatmap} activeDays={data.rhythm.activeDays} />
              <div className="mt-5 flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-widest text-white/50 sm:text-xs">
                <span>January</span><span className="hidden text-center sm:inline">Exam seasons glow brighter</span><span>December</span>
              </div>
            </div>
            </Reveal>
          </div>
        )
      case 'community':
        return (
          <div className="mx-auto w-full max-w-5xl">
            <SceneKicker phrase="Your people" accent={accent} />
            <h2 className="recap-reveal mt-4 max-w-4xl text-4xl font-black leading-tight text-white sm:text-6xl" style={{ '--d': '300ms' } as React.CSSProperties}>
              You shared spaces with <span className={accent}><AnimatedNumber value={data.community.fellowStudents} delay={380} /></span> students.
            </h2>
            <p className="recap-reveal mt-4 max-w-3xl text-lg leading-relaxed text-white/70" style={{ '--d': '430ms' } as React.CSSProperties}>
              Every message, question, resource, and challenge made the room feel more alive for someone else.
            </p>
            <div className="recap-stagger mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" style={{ '--d': '520ms' } as React.CSSProperties}>
              <StatCard label="Spaces joined" value={<AnimatedNumber value={data.community.spacesJoined} />} detail={data.community.spacesCreated ? `${data.community.spacesCreated} created by you` : undefined} />
              <StatCard label="Messages" value={<AnimatedNumber value={data.community.messages} />} detail={`${data.community.questionsAsked} questions asked`} />
              <StatCard label="Reactions" value={<AnimatedNumber value={data.community.reactionsReceived} />} detail={`${data.community.reactionsGiven} given back`} />
              <StatCard label="Challenges" value={<AnimatedNumber value={data.community.challengesStarted + data.community.dailyChallengesCompleted} />} detail={`${data.community.dailyChallengesCompleted} daily challenges completed`} />
              <StatCard label="Resources shared" value={<AnimatedNumber value={data.community.resourcesShared} />} />
              <StatCard label="Polls" value={<AnimatedNumber value={data.community.pollsCreated} />} detail={`${data.community.pollVotes} votes cast`} />
              <StatCard label="Notifications" value={<AnimatedNumber value={data.community.notificationsReceived} />} detail="Moments Chameleon called you back" />
              <StatCard label="Community color" value="Alive" detail="Measured from your real activity" />
            </div>
          </div>
        )
      case 'builder':
        return (
          <div className="mx-auto w-full max-w-5xl">
            <SceneKicker phrase="You built" accent={accent} />
            <h2 className="recap-reveal mt-4 max-w-4xl text-4xl font-black leading-tight text-white sm:text-6xl" style={{ '--d': '300ms' } as React.CSSProperties}>
              You did not only consume knowledge. <span className={accent}>You made things.</span>
            </h2>
            <div className="recap-stagger mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" style={{ '--d': '520ms' } as React.CSSProperties}>
              <StatCard label="IDE files" value={<AnimatedNumber value={data.builder.ideFiles} />} detail={data.builder.ideLanguages.join(' · ') || 'Your workspace story'} />
              <StatCard label="Lines created" value={<AnimatedNumber value={data.builder.ideLines} />} detail={`${data.builder.ideSharedFiles} files shared read-only`} />
              <StatCard label="Summaries" value={<AnimatedNumber value={data.builder.summariesPublished} />} detail={`${data.builder.summaryVotes} votes · ${formatNumber(data.builder.summaryCoins)} coins earned`} />
              <StatCard label="Reports" value={<AnimatedNumber value={data.builder.reportsSubmitted} />} detail={`${data.builder.reportsResolved} resolved or closed`} />
            </div>
            <p className="recap-reveal mt-6 rounded-3xl border border-sky-300/25 bg-sky-300/10 p-5 text-lg leading-relaxed text-white/80">
              IDE activity reflects files saved in your Chameleon workspace during 2026. Every experiment counts,
              even the ones that taught you what not to do.
            </p>
          </div>
        )
      case 'persona':
        return (
          <div className="relative mx-auto flex max-w-4xl flex-col items-center text-center">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, scale: 0.55, rotate: -14, y: 24 }}
              animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 170, damping: 14, mass: 0.8, delay: 0.12 }}
              className="relative mb-6 sm:mb-7"
            >
              <span aria-hidden="true" className="recap-pulse-ring recap-css-anim absolute inset-0 rounded-[2rem] border border-orange-300/60" />
              <div className="relative flex h-24 w-24 items-center justify-center rounded-[2rem] border border-orange-300/40 bg-orange-300/15 text-orange-200 shadow-[0_0_70px_rgba(251,146,60,0.35)]">
                <Award className="h-12 w-12" aria-hidden="true" />
              </div>
            </motion.div>
            <SceneKicker phrase="Your color" accent={accent} delay={0.22} />
            <h2
              aria-label={data.persona.title}
              className="mt-4 max-w-full pb-3 leading-[1.08] text-white"
              style={{ fontSize: `clamp(2.1rem, ${Math.min(11, 150 / Math.max(1, data.persona.title.length))}vw, 5.6rem)` }}
            >
              <HandwrittenText
                text={data.persona.title}
                delay={0.62}
                duration={1.5}
                underline
                ariaHidden
                className="text-orange-300"
                inkClassName="bg-gradient-to-r from-amber-200 via-orange-300 to-rose-300 bg-clip-text text-transparent"
              />
            </h2>
            <Reveal delay={2050}>
              <p className="mt-5 max-w-2xl text-xl leading-relaxed text-white/75">{data.persona.description}</p>
            </Reveal>
            <Reveal delay={2280}>
              <p className="mt-7 rounded-full border border-white/20 bg-white/10 px-6 py-3 text-base font-black text-white backdrop-blur-md">
                {data.persona.supportingStat}
              </p>
            </Reveal>
          </div>
        )
      case 'impact':
        return (
          <div className="mx-auto w-full max-w-5xl">
            <SceneKicker phrase="Your impact" accent={accent} />
            <h2 className="recap-reveal mt-4 max-w-4xl text-4xl font-black leading-tight text-white sm:text-6xl" style={{ '--d': '300ms' } as React.CSSProperties}>
              You weren’t just studying here. <span className="text-amber-300">You helped Chameleon grow.</span>
            </h2>
            <div className="recap-stagger mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" style={{ '--d': '520ms' } as React.CSSProperties}>
              <StatCard label="Students in 2026" value={<AnimatedNumber value={data.impact.totalStudents} delay={560} />} detail={`${formatNumber(data.impact.studentsJoined)} joined this year`} />
              <StatCard label="Quiz attempts" value={<AnimatedNumber value={data.impact.totalQuizAttempts} delay={640} />} detail={data.impact.quizSharePercent >= 0.05 ? `Your share: ${formatPercent(data.impact.quizSharePercent)}` : 'Every attempt counts'} />
              <StatCard label="Questions faced" value={<AnimatedNumber value={data.impact.totalQuestionsAttempted} delay={720} />} detail="By the whole community" />
              <StatCard label="Messages" value={<AnimatedNumber value={data.impact.totalMessages} delay={800} />} detail={data.impact.messageSharePercent >= 0.05 ? `Your share: ${formatPercent(data.impact.messageSharePercent)}` : 'Every message adds color'} />
            </div>

            {Math.max(data.impact.quizSharePercent, data.impact.messageSharePercent) >= 0.05 ? (
              <Reveal delay={860}>
                <div className="mt-5 rounded-3xl border border-amber-300/25 bg-black/25 p-5 backdrop-blur-md">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-200">Your visible share of the story</p>
                    <p className="text-2xl font-black tabular-nums text-white">
                      {formatPercent(Math.max(data.impact.quizSharePercent, data.impact.messageSharePercent))}
                    </p>
                  </div>
                  <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: Math.min(1, Math.max(0.07, Math.sqrt(Math.max(data.impact.quizSharePercent, data.impact.messageSharePercent) / 100) * 2.4)) }}
                      transition={{ duration: reduceMotion ? 0 : 1.15, delay: reduceMotion ? 0 : 0.95, ease: EASE_OUT }}
                      className="relative h-full origin-left rounded-full bg-gradient-to-r from-emerald-300 via-amber-300 to-rose-300"
                    >
                      <span className="recap-card-shine recap-css-anim absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/60 to-transparent" />
                    </motion.div>
                  </div>
                  <p className="mt-2 text-sm text-white/60">
                    {data.impact.messageSharePercent >= data.impact.quizSharePercent
                      ? 'Measured from your share of Study Space messages.'
                      : 'Measured from your share of quiz attempts.'}
                  </p>
                </div>
              </Reveal>
            ) : null}
            <div className="recap-stagger mt-5 grid gap-3 sm:grid-cols-2" style={{ '--d': '1120ms' } as React.CSSProperties}>
              {data.impact.quizPercentile ? (
                <div className="recap-reveal rounded-3xl border border-amber-300/30 bg-amber-300/10 p-5 text-white">
                  <div className="relative mb-3 h-16 w-16">
                    <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden="true">
                      <circle cx="32" cy="32" r="27" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="6" />
                      <motion.circle
                        cx="32" cy="32" r="27" fill="none" stroke="#fcd34d" strokeWidth="6" strokeLinecap="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: data.impact.quizPercentile / 100 }}
                        transition={{ duration: reduceMotion ? 0 : 1.25, delay: reduceMotion ? 0 : 1.25, ease: EASE_OUT }}
                        style={{ filter: 'drop-shadow(0 0 6px rgba(252,211,77,0.65))' }}
                      />
                    </svg>
                    <Trophy className="absolute inset-0 m-auto h-7 w-7 text-amber-300" aria-hidden="true" />
                  </div>
                  <p className="text-2xl font-black">Top {Math.max(1, 101 - data.impact.quizPercentile)}%</p>
                  <p className="mt-1 text-white/70">Among students who solved quizzes in 2026.</p>
                </div>
              ) : null}
              {data.impact.levelRank ? (
                <div className="recap-reveal rounded-3xl border border-emerald-300/30 bg-emerald-300/10 p-5 text-white">
                  <Flame className="mb-3 h-7 w-7 text-emerald-300" aria-hidden="true" />
                  <p className="text-2xl font-black">#{data.impact.levelRank} in your level</p>
                  <p className="mt-1 text-white/70">Among {formatNumber(data.impact.levelGroupSize || 0)} quiz-active students.</p>
                </div>
              ) : null}
              {data.impact.messagePercentile ? (
                <div className="recap-reveal rounded-3xl border border-pink-300/30 bg-pink-300/10 p-5 text-white">
                  <div className="relative mb-3 h-16 w-16">
                    <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden="true">
                      <circle cx="32" cy="32" r="27" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="6" />
                      <motion.circle
                        cx="32" cy="32" r="27" fill="none" stroke="#f9a8d4" strokeWidth="6" strokeLinecap="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: data.impact.messagePercentile / 100 }}
                        transition={{ duration: reduceMotion ? 0 : 1.25, delay: reduceMotion ? 0 : 1.4, ease: EASE_OUT }}
                        style={{ filter: 'drop-shadow(0 0 6px rgba(249,168,212,0.65))' }}
                      />
                    </svg>
                    <HeartHandshake className="absolute inset-0 m-auto h-7 w-7 text-pink-300" aria-hidden="true" />
                  </div>
                  <p className="text-2xl font-black">Top {Math.max(1, 101 - data.impact.messagePercentile)}% community voice</p>
                  <p className="mt-1 text-white/70">Among students who messaged in Study Spaces.</p>
                </div>
              ) : null}
              <div className="recap-reveal rounded-3xl border border-white/15 bg-white/[0.07] p-5 text-white">
                <Users className="mb-3 h-7 w-7 text-cyan-300" aria-hidden="true" />
                <p className="text-2xl font-black">One of {formatNumber(data.impact.totalStudents)}</p>
                <p className="mt-1 text-white/70">
                  And still unmistakably you. {formatNumber(data.impact.totalSpacesCreated)} spaces and{' '}
                  {formatNumber(data.impact.totalSummariesPublished)} summaries were created this year.
                </p>
              </div>
            </div>
          </div>
        )
      case 'final':
        return (
          <div className="mx-auto grid w-full max-w-6xl items-center gap-5 sm:gap-8 lg:grid-cols-[0.9fr_1.1fr]">
            <Reveal delay={180} className="mx-auto w-full max-w-[218px] sm:max-w-[360px]"><div className="recap-final-float recap-css-anim relative aspect-[9/16] max-h-[44dvh] w-full overflow-hidden rounded-[2rem] border border-amber-300/35 bg-gradient-to-b from-[#211603] via-[#713f12] to-black p-4 text-center shadow-[0_30px_100px_rgba(0,0,0,0.55)] sm:max-h-[68dvh] sm:p-6"><span aria-hidden="true" className="recap-card-shine recap-css-anim pointer-events-none absolute inset-y-0 left-0 z-10 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
              <p className={`${pacifico.className} text-3xl text-amber-300 sm:text-4xl`}>Chameleon</p>
              <p className="mt-2 text-[10px] font-black uppercase tracking-[0.28em] text-white/60">Wrapped 2026</p>
              <p className="mt-4 text-xl font-black leading-tight text-white sm:mt-10 sm:text-3xl">{data.user.name}</p>
              <p className={`${pacifico.className} mt-1.5 text-[1.3rem] leading-tight text-amber-200 sm:mt-3 sm:text-3xl`}>{data.persona.title}</p>
              <div className="mt-4 grid grid-cols-2 gap-2.5 text-white sm:mt-9 sm:gap-3">
                {getFinalStats(data).map(([value, label]) => (
                  <div key={label} className="rounded-2xl bg-white/10 p-2.5 sm:p-3">
                    <p className="text-xl font-black sm:text-2xl">{value}</p>
                    <p className="text-[9px] font-black uppercase leading-tight tracking-wider text-white/55 sm:text-[10px] sm:tracking-widest">{label}</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs font-black text-amber-200 sm:mt-9 sm:text-sm">You helped Chameleon grow.</p>
            </div></Reveal>
            <div>
              <h2 className="recap-reveal mt-2 text-3xl font-black leading-tight text-white sm:mt-4 sm:text-6xl" style={{ '--d': '300ms' } as React.CSSProperties}>
                Take your 2026 with you.
              </h2>
              <p className="recap-reveal mt-3 hidden max-w-xl text-base leading-relaxed text-white/70 sm:mt-5 sm:block sm:text-lg" style={{ '--d': '430ms' } as React.CSSProperties}>
                Download a vertical 1080 × 1920 card or share it directly. Only the stats shown here leave Chameleon,
                and only when you choose.
              </p>
              <div className="mt-4 sm:mt-6">
                <HandwrittenText
                  text="See you in 2027"
                  delay={0.72}
                  duration={1.25}
                  underline
                  className="text-3xl leading-tight text-amber-300 sm:text-5xl"
                />
              </div>
              <Reveal delay={1500}>
              <div className="mt-4 flex flex-wrap gap-2.5 sm:mt-8 sm:gap-3">
                <motion.button
                  type="button"
                  whileHover={reduceMotion ? undefined : { y: -2, scale: 1.015 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                  onClick={shareCard}
                  className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-5 py-3 text-sm font-black sm:px-6 sm:py-3.5 sm:text-base text-black shadow-[0_12px_40px_rgba(250,204,21,0.3)] transition hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200/60"
                >
                  <Share2 className="h-5 w-5" aria-hidden="true" /> Share my year
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={reduceMotion ? undefined : { y: -2, scale: 1.015 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                  onClick={downloadCard}
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-black sm:px-6 sm:py-3.5 sm:text-base text-white backdrop-blur-md transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
                >
                  <Download className="h-5 w-5" aria-hidden="true" /> Download PNG
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={reduceMotion ? undefined : { y: -2, scale: 1.015 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                  onClick={() => goTo(0)}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-sm font-black sm:px-6 sm:py-3.5 sm:text-base text-white/85 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
                >
                  <RotateCcw className="h-5 w-5" aria-hidden="true" /> Replay
                </motion.button>
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 rounded-full px-5 py-3.5 font-black text-amber-200 transition hover:-translate-y-0.5 hover:bg-white/10 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200/50"
                >
                  <Home className="h-5 w-5" aria-hidden="true" /> Back to Chameleon
                </Link>
              </div>
              </Reveal>
              <p aria-live="polite" className="mt-5 min-h-6 text-sm font-bold text-amber-100">{shareStatus}</p>
              {data.partialSources.length ? (
                <p className="mt-2 text-xs leading-relaxed text-white/45">
                  Some activity sources were unavailable, so this recap includes everything Chameleon could safely load.
                </p>
              ) : null}
            </div>
          </div>
        )
      default:
        return null
    }
  }

  return (
    <PauseContext.Provider value={paused}>
    <main
      className={`fixed inset-0 z-[120] overflow-hidden bg-black text-white ${paused ? 'recap-paused' : ''}`}
      onTouchStart={(event) => {
        const touch = event.touches[0]
        touchStart.current = { x: touch.clientX, y: touch.clientY, time: Date.now() }
        holdPausedRef.current = false
        holdTimer.current = window.setTimeout(() => {
          holdPausedRef.current = true
          setPaused(true)
        }, 450)
      }}
      onTouchEnd={(event) => {
        if (holdTimer.current) window.clearTimeout(holdTimer.current)
        const start = touchStart.current
        const touch = event.changedTouches[0]
        touchStart.current = null
        if (!start) return
        const deltaX = touch.clientX - start.x
        const held = Date.now() - start.time > 450
        if (held) {
          if (holdPausedRef.current) setPaused(false)
          holdPausedRef.current = false
          return
        }
        if (Math.abs(deltaX) > 55) {
          if (deltaX < 0) next()
          else previous()
        }
      }}
      onTouchCancel={() => {
        if (holdTimer.current) window.clearTimeout(holdTimer.current)
        if (holdPausedRef.current) setPaused(false)
        holdPausedRef.current = false
        touchStart.current = null
      }}
    >
      <style>{recapAnimationCss}</style>
      <AmbientBackground theme={theme} index={index} direction={direction} />
      <Confetti
        key={scene.id}
        active={['persona', 'impact', 'final'].includes(scene.id)}
        delay={scene.id === 'persona' ? 1.55 : scene.id === 'impact' ? 0.95 : 0.4}
      />

      <div className="relative z-20 mx-auto flex h-full w-full max-w-7xl flex-col px-4 pb-5 pt-4 sm:px-8 sm:pb-8 sm:pt-6">
        <header className="flex items-center gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`${pacifico.className} text-2xl text-amber-300 sm:text-3xl`}>Chameleon</span>
            <span className="hidden rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-white/75 sm:inline">
              Wrapped 2026
            </span>
            {data.mode !== 'real' ? (
              <span className="whitespace-nowrap rounded-full bg-cyan-300 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.14em] text-black sm:px-3 sm:text-[10px] sm:tracking-[0.18em]">
                Demo data
              </span>
            ) : null}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="mr-1 whitespace-nowrap text-xs font-black text-white/60">{index + 1} / {scenes.length}</span>
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              aria-label={paused ? 'Resume story' : 'Pause story'}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/25 backdrop-blur-md transition hover:scale-105 hover:bg-white/15 active:scale-90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
            >
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
            <Link
              href="/profile"
              aria-label="Close recap"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/25 backdrop-blur-md transition hover:scale-105 hover:bg-white/15 active:scale-90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
            >
              <X className="h-5 w-5" />
            </Link>
          </div>
        </header>

        <div className="mt-4 flex gap-1.5" aria-label={`Scene ${index + 1} of ${scenes.length}: ${scene.label}`}>
          {scenes.map((item, itemIndex) => (
            <button
              key={item.id}
              type="button"
              onClick={() => goTo(itemIndex)}
              aria-label={`Go to ${item.label}`}
              className="group h-5 flex-1 transition-transform duration-200 hover:scale-y-125 focus-visible:outline-none active:scale-y-150"
            >
              <span className="block h-1.5 overflow-hidden rounded-full bg-white/20 shadow-inner group-focus-visible:ring-2 group-focus-visible:ring-white">
                <span
                  key={itemIndex === index ? scene.id : item.id}
                  ref={itemIndex === index ? progressFillRef : undefined}
                  className="block h-full origin-left rounded-full bg-gradient-to-r from-amber-200 via-amber-300 to-emerald-300 shadow-[0_0_10px_rgba(250,204,21,0.65)] will-change-transform"
                  style={{
                    transform: `scaleX(${itemIndex < index || (itemIndex === index && (reduceMotion || index === scenes.length - 1)) ? 1 : itemIndex === index ? Math.min(1, elapsedRef.current / sceneDuration) : 0})`,
                  }}
                />
              </span>
            </button>
          ))}
        </div>

        <motion.section
          drag={reduceMotion || scene.id === 'final' ? false : 'x'}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.14}
          dragMomentum={false}
          dragDirectionLock
          whileDrag={{ scale: 0.995 }}
          onDragEnd={(_, info) => {
            if (info.offset.x < -72 || info.velocity.x < -520) next()
            else if (info.offset.x > 72 || info.velocity.x > 520) previous()
          }}
          style={{ touchAction: 'pan-y' }}
          className="relative flex min-h-0 flex-1 cursor-grab flex-col overflow-y-auto py-6 [perspective:1200px] [scrollbar-width:none] active:cursor-grabbing [&::-webkit-scrollbar]:hidden sm:py-8"
        >
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={scene.id}
              custom={direction}
              variants={sceneVariants}
              initial={reduceMotion ? { opacity: 0 } : 'enter'}
              animate={reduceMotion ? { opacity: 1, transition: { duration: 0 } } : 'center'}
              exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : 'exit'}
              className="my-auto w-full will-change-transform"
            >
              {renderScene()}
            </motion.div>
          </AnimatePresence>
        </motion.section>

        <footer className="relative z-30 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={previous}
            disabled={index === 0}
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-5 py-3 font-black text-white backdrop-blur-md transition enabled:hover:-translate-y-0.5 enabled:hover:bg-white/15 enabled:active:scale-95 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Back
          </button>
          <p className="hidden items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-white/45 md:flex">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Tap, swipe, or use arrow keys
          </p>
          {index < scenes.length - 1 ? (
            <button
              type="button"
              onClick={next}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-black text-black shadow-xl transition hover:-translate-y-0.5 hover:bg-amber-200 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200/60"
            >
              Next <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-6 py-3 font-black text-black">
              <Palette className="h-5 w-5" aria-hidden="true" /> 2026 complete
            </span>
          )}
        </footer>
      </div>

      {scene.id !== 'final' ? (
        <>
          <button
            type="button"
            aria-label="Previous scene"
            onClick={previous}
            className="absolute bottom-24 left-0 top-24 z-10 w-[16%] cursor-w-resize transition-colors active:bg-white/[0.035] focus-visible:outline-none"
          />
          <button
            type="button"
            aria-label="Next scene"
            onClick={next}
            className="absolute bottom-24 right-0 top-24 z-10 w-[16%] cursor-e-resize transition-colors active:bg-white/[0.035] focus-visible:outline-none"
          />
        </>
      ) : null}

      <span className="sr-only" aria-live="polite">{scene.label}</span>
      <span className="sr-only">
        <CalendarDays /> <Code2 /> <MoonStar />
      </span>
    </main>
    </PauseContext.Provider>
  )
}
