"use client"

import { useEffect, useState, useMemo } from "react"
import { getStudentSession } from "@/lib/auth"
import { createBrowserClient } from "@/lib/supabase/client"
import { motion, AnimatePresence } from "framer-motion"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { LoadingSpinner } from "@/components/ui/loading-spinner"
import { ArrowLeft, User, BookOpen, Star, Award, Calendar, GraduationCap, Shield, Edit3, LogOut, Save, X, TrendingUp, Mail, Phone, Video, FileText, Trophy, Palette, Check, Sun, Moon, Laptop, Coins, ShoppingBag, Zap, ShieldCheck, Lock, Sparkles, MousePointer, MousePointer2, Search, ChevronUp, ChevronDown, Trash2, Plus, ShieldAlert, Loader2, Contrast, Download, CheckCircle2, ArrowUpRight, Crosshair, CircleDot, Flame, Flower2, Terminal, Orbit, LifeBuoy, Bug, RefreshCw, MessageSquareWarning, Clock } from "lucide-react"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ReportModal } from "@/components/reports/ReportModal"
import { getUserReports } from "@/lib/actions/report-actions"
import { UserReport } from "@/lib/types"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/components/ToastProvider"
import { toast } from "sonner"
import Image from "next/image"
import { useAddNotification } from "@/components/notification"
import { DeleteAccountDialog } from "@/components/delete-account-dialog"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"

import dynamic from 'next/dynamic'
const AdBanner = dynamic(() => import("@/components/AdBanner"), { ssr: false })
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Separator } from "@/components/ui/separator"
import { useTheme } from "@/components/theme-provider"
import { useColorTheme } from "@/components/color-theme-provider"
import AvatarBorder from "@/components/visual-effects/avatar-border"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { getInventoryItemMeta } from "@/lib/store-catalog"
import AnalyticsPrivacyControl from "@/components/AnalyticsPrivacyControl"
import Recap2026Entry from "@/components/recap-2026-entry"



interface QuizQuestion {
  correct: boolean;
  question_text: string;
}

// Dot Plot with KDE Visualization Component
function ProgressDotPlot({ quizData }: { quizData: any[] }) {
  if (!quizData.length) return null;

  // Process quiz data for visualization
  const processData = () => {
    // Filter and sort by date
    const sortedData = [...quizData]
      .filter(attempt => attempt.score !== undefined && attempt.score !== null)
      .sort((a, b) => new Date(a.solved_at || a.created_at).getTime() - new Date(b.solved_at || b.created_at).getTime());
    
    if (sortedData.length === 0) return [];
    
    return sortedData.map((attempt, index) => {
      return {
        trial: index + 1,
        score: Math.round(Number(attempt.score)),
        date: new Date(attempt.solved_at || attempt.created_at).toLocaleDateString(),
        quizTitle: attempt.quiz_title || "Quiz",
        totalQuestions: attempt.total_questions || "N/A"
      };
    });
  };

  const data = processData();
  if (data.length === 0) return null;

  const maxTrial = data.length;

  return (
    <Card className="bg-card border-border shadow-xl mt-8">
      <CardHeader>
        <CardTitle className="text-2xl font-outfit font-extrabold italic tracking-tight text-foreground flex items-center gap-2">
          <TrendingUp className="w-6 h-6 text-primary" />
          Progress Over <span className="text-primary">Attempts</span>
        </CardTitle>
        <CardDescription className="text-muted-foreground font-outfit">
          Your performance across quiz attempts with real-time trend visualization
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="relative h-64">
          {/* Y-axis labels */}
          <div className="absolute left-0 top-0 h-full flex flex-col justify-between text-xs text-muted-foreground py-2">
            <span>100</span>
            <span>75</span>
            <span>50</span>
            <span>25</span>
            <span>0</span>
          </div>
          
          {/* Main chart area */}
          <div className="ml-8 h-full relative">
            {/* Horizontal grid lines */}
            {[0, 25, 50, 75, 100].map((score) => (
              <div 
                key={score}
                className="absolute left-0 right-0 border-t border-border"
                style={{ top: `${100 - score}%` }}
              />
            ))}
            
            {/* Connection lines between dots */}
            <svg className="absolute inset-0 w-full h-full" style={{ pointerEvents: 'none' }}>
              {data.slice(0, -1).map((point, i) => {
                const nextPoint = data[i + 1];
                return (
                  <line
                    key={i}
                    x1={`${(point.trial / maxTrial) * 100}%`}
                    y1={`${100 - point.score}%`}
                    x2={`${(nextPoint.trial / maxTrial) * 100}%`}
                    y2={`${100 - nextPoint.score}%`}
                    stroke="var(--primary)"
                    strokeOpacity="0.5"
                    strokeWidth="2"
                  />
                );
              })}
            </svg>
            
            {/* Data points */}
            {data.map((point, i) => (
              <div
                key={i}
                className="absolute w-4 h-4 rounded-full bg-primary border-2 border-background shadow-md transform -translate-x-1/2 -translate-y-1/2 cursor-pointer group z-10"
                style={{
                  left: `${(point.trial / maxTrial) * 100}%`,
                  top: `${100 - point.score}%`
                }}
              >
                <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-popover text-popover-foreground text-xs p-2 rounded whitespace-nowrap shadow-xl z-20 font-outfit border border-border">
                  <div className="font-bold text-primary">{point.quizTitle}</div>
                  <div>Trial {point.trial}: <span className="font-bold">{point.score}%</span></div>
                  <div className="text-muted-foreground">Date: {point.date}</div>
                </div>
              </div>
            ))}
          </div>
          
          {/* X-axis labels */}
          <div className="ml-8 mt-2 flex justify-between text-xs text-muted-foreground">
            <span>Trial 1</span>
            <span>Trial {Math.floor(maxTrial/2)}</span>
            <span>Trial {maxTrial}</span>
          </div>
        </div>
        
        <div className="mt-4 text-sm text-muted-foreground font-outfit">
          <p style={{marginTop: "3rem"}}>This protocol visualization tracks your performance over sequential attempts.</p>
          <div className="mt-2 flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-primary"></span>
            <span>Identifier for each attempt</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="w-4 h-0.5 bg-primary/50"></span>
            <span>Progress vector mapping performance trend</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Helper function to extract Google Drive folder ID from URL and create internal drive link
function createDriveLink(googleDriveUrl: string | string[] | undefined, subjectName?: string): string {
  if (!googleDriveUrl) {
    return '#'
  }
  const url = Array.isArray(googleDriveUrl) ? googleDriveUrl[0] : googleDriveUrl
  if (!url || url === '' || url === ' ') {
    return '#'
  }
  
  const folderIdMatch = url.match(/folders\/([a-zA-Z0-9_-]+)/)
  if (folderIdMatch && folderIdMatch[1]) {
    const folderId = folderIdMatch[1]
    const subjectParam = subjectName ? `?subject=${encodeURIComponent(subjectName)}` : ''
    return `/drive/${folderId}${subjectParam}`
  }
  return url
}

function getCurrentTerm(): 'term1' | 'term2' {
  const now = new Date()
  const month = now.getMonth() + 1 
  if (month >= 2 && month <= 8) {
    return 'term2'
  }
  return 'term1'
}

function checkAndResetRegistrations(registrations: any): { lastUpdated: string; courses: string[] } | null {
  const now = new Date()
  if (!registrations || !registrations.lastUpdated) {
    return { lastUpdated: now.toISOString(), courses: [] }
  }

  const lastUpdated = new Date(registrations.lastUpdated)
  const currentYear = now.getUTCFullYear()

  // Reset target dates in UTC:
  // - Feb 1 of current year (Month 1, 0-indexed)
  // - June 1 of current year (Month 5, 0-indexed)
  // - Feb 1 of previous year
  // - June 1 of previous year
  const resetDates = [
    new Date(Date.UTC(currentYear, 1, 1)),
    new Date(Date.UTC(currentYear, 5, 1)),
    new Date(Date.UTC(currentYear - 1, 1, 1)),
    new Date(Date.UTC(currentYear - 1, 5, 1)),
  ]

  // Filter for reset dates that are in the past
  const pastResetDates = resetDates
    .filter(d => d <= now)
    .sort((a, b) => b.getTime() - a.getTime())

  const mostRecentReset = pastResetDates[0]

  if (lastUpdated < mostRecentReset) {
    // Expired! Reset to empty array and update the lastUpdated timestamp
    return { lastUpdated: now.toISOString(), courses: [] }
  }

  return null // Not expired, no reset needed
}

function ColorThemeSelector({ inventory }: { inventory: string[] }) {
  const { colorTheme, setColorTheme } = useColorTheme()

  const colorThemes = [
    { value: "default", label: "Default (Gold)", colors: ["44 98% 57%", "44 90% 45%", "44 85% 35%"] },
    { value: "volcano", label: "Volcano", colors: ["14 100% 57%", "24 95% 53%", "14 100% 57%"] },
    { value: "nightowl", label: "Night Owl", colors: ["207 90% 54%", "286 85% 60%", "171 100% 41%"] },
    { value: "skyblue", label: "Sky Blue", colors: ["199 89% 48%", "204 96% 27%", "186 100% 69%"] },
    { value: "sunset", label: "Sunset", colors: ["340 82% 52%", "25 95% 53%", "291 64% 42%"] },
    { value: "forest", label: "Forest", colors: ["142 76% 36%", "84 68% 42%", "173 58% 39%"] },
    { value: "ocean", label: "Ocean", colors: ["212 100% 48%", "188 78% 41%", "199 89% 48%"] },
    { value: "lavender", label: "Lavender", colors: ["262 83% 58%", "291 47% 51%", "280 67% 80%"] },
    { value: "rose", label: "Rose", colors: ["330 81% 60%", "346 77% 49%", "350 89% 60%"] },
    { value: "amber", label: "Amber", colors: ["32 95% 44%", "38 92% 50%", "45 93% 47%"] },
    { value: "mint", label: "Mint", colors: ["158 64% 52%", "168 76% 42%", "160 84% 39%"] },
    { value: "crimson", label: "Crimson", colors: ["348 83% 47%", "356 75% 53%", "340 82% 52%"] },
    { value: "indigo", label: "Indigo", colors: ["239 84% 67%", "243 75% 59%", "249 95% 63%"] },
    { value: "emerald", label: "Emerald", colors: ["158 64% 52%", "142 76% 36%", "152 60% 53%"] },
    { value: "coral", label: "Coral", colors: ["16 100% 66%", "14 91% 68%", "351 95% 71%"] },
    { value: "diamond", label: "Diamond (Premium)", colors: ["185 100% 57%", "195 90% 45%", "185 100% 75%"], premium: true },
    { value: "luxury", label: "Luxury Velvet (Premium)", colors: ["45 100% 50%", "275 80% 25%", "45 100% 70%"], premium: true },
    { value: "cyberpunk", label: "Cyberpunk Neon (Premium)", colors: ["327 100% 54%", "190 100% 45%", "272 85% 60%"], premium: true },
    { value: "matrix", label: "Matrix Hacker (Premium)", colors: ["120 100% 45%", "120 60% 12%", "120 100% 70%"], premium: true },
    { value: "nebula", label: "Cosmic Nebula (Premium)", colors: ["280 85% 55%", "15 95% 55%", "330 90% 50%"], premium: true },
    { value: "glacier", label: "Arctic Glacier (Premium)", colors: ["195 100% 70%", "210 30% 25%", "195 100% 90%"], premium: true },
    { value: "solaris", label: "Solaris Supernova (Solar Flare)", colors: ["38 100% 50%", "12 95% 48%", "24 100% 52%"], premium: true },
  ]

  return (
    <Card className="bg-card border-border mb-6 shadow-xl">
      <CardHeader>
        <CardTitle className="font-outfit font-bold italic flex items-center gap-2">
          <Palette className="size-5 text-primary"/> Color Theme
        </CardTitle>
        <CardDescription className="font-outfit text-muted-foreground">Choose your favorite color palette globally</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {colorThemes.map((theme) => {
            const isOwned = !theme.premium || inventory.includes(`theme-${theme.value}`)
            return (
              <button
                key={theme.value}
                onClick={() => {
                  if (!isOwned) {
                    toast.error("This theme is premium! You must purchase it from the store first.")
                    return
                  }
                  setColorTheme(theme.value as any)
                }}
                disabled={!isOwned}
                className={`relative p-4 border-2 rounded-lg transition-all hover:border-primary/50 ${
                  colorTheme === theme.value 
                    ? "border-primary bg-primary/10" 
                    : isOwned 
                      ? "border-border/30 bg-muted/20 cursor-pointer" 
                      : "border-border/20 bg-muted/5 opacity-60 cursor-not-allowed"
                }`}
              >
                {theme.premium && (
                  <span className="absolute top-1.5 left-1.5 text-[8px] uppercase tracking-wider font-bold bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 px-1 py-0.5 rounded-full border border-yellow-500/20 animate-pulse">
                    Premium
                  </span>
                )}
                <div className="space-y-3 pt-2">
                  <div className="flex gap-1 justify-center">
                    {theme.colors.map((color, idx) => (
                      <div
                        key={idx}
                        className="h-8 w-8 rounded-full border border-background shadow-sm"
                        style={{ backgroundColor: `hsl(${color})` }}
                      />
                    ))}
                  </div>
                  <p className="text-xs font-medium text-center font-outfit text-foreground">{theme.label}</p>
                </div>
                {colorTheme === theme.value ? (
                  <div className="absolute top-2 right-2">
                    <Check className="size-4 text-primary" />
                  </div>
                ) : !isOwned ? (
                  <div className="absolute top-2 right-2 text-muted-foreground/60">
                    <Lock className="size-3.5" />
                  </div>
                ) : null}
              </button>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

function ThemeModeSelector() {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  
  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) return null

  const themeOptions = [
    { value: "light", label: "Light", icon: <Sun className="size-8 mb-2" /> },
    { value: "dark", label: "Dark", icon: <Moon className="size-8 mb-2" /> },
    { value: "system", label: "System", icon: <Laptop className="size-8 mb-2" /> }
  ]

  return (
    <Card className="bg-card border-border shadow-xl">
      <CardHeader>
        <CardTitle className="font-outfit font-bold italic flex items-center gap-2">
          <Laptop className="size-5 text-primary"/> Appearance Mode
        </CardTitle>
        <CardDescription className="font-outfit text-muted-foreground">Select Light/Dark interface</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {themeOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setTheme(opt.value)}
              className={`flex flex-col items-center justify-center p-6 border-2 rounded-lg transition-all ${
                theme === opt.value 
                  ? "border-primary bg-primary/10 text-primary" 
                  : "border-border/30 bg-muted/20 text-muted-foreground hover:border-primary/50 hover:text-foreground"
              }`}
            >
              {opt.icon}
              <span className="font-medium font-outfit">{opt.label}</span>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

function VisualEffectsSettings({ 
  inventory = [],
  userAvatar,
  username = "You"
}: { 
  inventory?: string[]
  userAvatar?: string | null
  username?: string
}) {
  const [backgroundEnabled, setBackgroundEnabled] = useState(true)
  const [smoothScrollEnabled, setSmoothScrollEnabled] = useState(true)
  const [glassmorphismEnabled, setGlassmorphismEnabled] = useState(true)
  const [performanceMode, setPerformanceMode] = useState<'performance' | 'power-save'>('performance')
  
  // Equipped items
  const [equippedBorder, setEquippedBorder] = useState<string | null>(null)
  const [equippedCursor, setEquippedCursor] = useState<string | null>(null)
  const isPowerSave = performanceMode === 'power-save'

  useEffect(() => {
    setBackgroundEnabled(localStorage.getItem('chameleon_bg_animation') !== 'false')
    setSmoothScrollEnabled(localStorage.getItem('chameleon_smooth_scroll') !== 'false')
    setGlassmorphismEnabled(localStorage.getItem('chameleon_glassmorphism') !== 'false')
    setPerformanceMode((localStorage.getItem('chameleon_perf_mode') as 'performance' | 'power-save') || 'performance')
    
    // Load equipped states
    setEquippedBorder(localStorage.getItem('chameleon-equipped-border'))
    setEquippedCursor(localStorage.getItem('chameleon-equipped-cursor'))
  }, [])

  const playEquipSound = () => {
    if (typeof window === 'undefined') return
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)()
      const osc = audioCtx.createOscillator()
      const gain = audioCtx.createGain()
      osc.connect(gain)
      gain.connect(audioCtx.destination)
      osc.type = 'sine'
      osc.frequency.setValueAtTime(523.25, audioCtx.currentTime) // C5
      osc.frequency.exponentialRampToValueAtTime(783.99, audioCtx.currentTime + 0.08) // G5
      gain.gain.setValueAtTime(0.04, audioCtx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12)
      osc.start()
      osc.stop(audioCtx.currentTime + 0.12)
    } catch {
      // Audio context might be restricted
    }
  }

  const handleBgToggle = () => {
    const newVal = !backgroundEnabled;
    setBackgroundEnabled(newVal)
    localStorage.setItem('chameleon_bg_animation', String(newVal))
    window.dispatchEvent(new Event('chameleon_visual_settings_changed'))
  }

  const handleSmoothScrollToggle = () => {
    const newVal = !smoothScrollEnabled;
    setSmoothScrollEnabled(newVal)
    localStorage.setItem('chameleon_smooth_scroll', String(newVal))
    window.dispatchEvent(new Event('chameleon_visual_settings_changed'))
  }

  const handleGlassmorphismToggle = () => {
    const newVal = !glassmorphismEnabled;
    setGlassmorphismEnabled(newVal)
    localStorage.setItem('chameleon_glassmorphism', String(newVal))
    window.dispatchEvent(new Event('chameleon_visual_settings_changed'))
  }

  const handlePerfModeChange = (mode: 'performance' | 'power-save') => {
    setPerformanceMode(mode)
    localStorage.setItem('chameleon_perf_mode', mode)
    if (mode === 'power-save') {
      setBackgroundEnabled(false)
      setSmoothScrollEnabled(false)
      setGlassmorphismEnabled(false)
      localStorage.setItem('chameleon_bg_animation', 'false')
      localStorage.setItem('chameleon_smooth_scroll', 'false')
      localStorage.setItem('chameleon_glassmorphism', 'false')
    }
    window.dispatchEvent(new Event('chameleon_visual_settings_changed'))
  }

  const handleEquipBorder = (borderId: string | null) => {
    playEquipSound()
    if (borderId) {
      localStorage.setItem('chameleon-equipped-border', borderId)
      setEquippedBorder(borderId)
      toast.success('Avatar border equipped!')
    } else {
      localStorage.removeItem('chameleon-equipped-border')
      setEquippedBorder(null)
      toast.info('Default avatar border restored.')
    }
    window.dispatchEvent(new Event('chameleon_visual_settings_changed'))
  }

  const handleEquipCursor = (cursorId: string | null) => {
    playEquipSound()
    if (cursorId) {
      localStorage.setItem('chameleon-equipped-cursor', cursorId)
      setEquippedCursor(cursorId)
      toast.success('Cursor trail equipped!')
    } else {
      localStorage.removeItem('chameleon-equipped-cursor')
      setEquippedCursor(null)
      toast.info('Default pointer restored.')
    }
    window.dispatchEvent(new Event('chameleon_visual_settings_changed'))
  }

  const ALL_BORDERS = [
    {
      id: null,
      name: "None / Default",
      desc: "Standard minimalist border styling without special aura.",
      badge: "Classic",
      badgeColor: "bg-muted/80 text-muted-foreground border-border/60",
      glowGradient: "from-muted/10 via-card to-card",
      equippedRing: "ring-2 ring-primary/40 border-primary shadow-lg shadow-primary/10",
      color: "from-slate-400 to-slate-600"
    },
    {
      id: "border-gold-glow",
      name: "Gold Glow Border",
      desc: "Rotates with a royal golden radiance and warm amber aura.",
      badge: "Legendary",
      badgeColor: "bg-amber-500/15 text-amber-400 border-amber-500/30",
      glowGradient: "from-amber-500/15 via-yellow-500/5 to-card",
      equippedRing: "ring-2 ring-amber-500/50 border-amber-500/60 shadow-lg shadow-amber-500/15",
      color: "from-amber-400 to-yellow-500"
    },
    {
      id: "border-cosmic-aurora",
      name: "Cosmic Aurora Border",
      desc: "Waving ethereal gradient of emerald green, deep cyan & violet.",
      badge: "Mythic",
      badgeColor: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
      glowGradient: "from-cyan-500/15 via-emerald-500/5 to-card",
      equippedRing: "ring-2 ring-cyan-500/50 border-cyan-500/60 shadow-lg shadow-cyan-500/15",
      color: "from-emerald-400 via-cyan-500 to-indigo-600"
    },
    {
      id: "border-neon-glitch",
      name: "Cyber Neon Border",
      desc: "High-frequency cyberpunk glitching dual-shadow aura.",
      badge: "Cyberpunk",
      badgeColor: "bg-fuchsia-500/15 text-fuchsia-400 border-fuchsia-500/30",
      glowGradient: "from-fuchsia-500/15 via-cyan-500/5 to-card",
      equippedRing: "ring-2 ring-fuchsia-500/50 border-fuchsia-500/60 shadow-lg shadow-fuchsia-500/15",
      color: "from-cyan-400 via-indigo-500 to-fuchsia-500"
    },
    {
      id: "border-infernal-flame",
      name: "Infernal Flame",
      desc: "Dual reverse-spinning molten fire auras with radiant heat flickers.",
      badge: "Infernal",
      badgeColor: "bg-orange-500/15 text-orange-400 border-orange-500/30",
      glowGradient: "from-red-500/20 via-orange-500/10 to-card",
      equippedRing: "ring-2 ring-orange-500/50 border-orange-500/60 shadow-lg shadow-orange-500/20",
      color: "from-red-500 via-orange-500 to-amber-400"
    },
    {
      id: "border-sakura-bloom",
      name: "Sakura Blossom",
      desc: "Harmonic orbital halo of pastel cherry blossoms with breathing pulse.",
      badge: "Botanical",
      badgeColor: "bg-pink-500/15 text-pink-400 border-pink-500/30",
      glowGradient: "from-pink-500/20 via-rose-500/10 to-card",
      equippedRing: "ring-2 ring-pink-500/50 border-pink-500/60 shadow-lg shadow-pink-500/20",
      color: "from-rose-400 via-pink-500 to-fuchsia-400"
    },
    {
      id: "border-arcane-portal",
      name: "Arcane Void Portal",
      desc: "Gravitational event horizon vortex with deep cosmic accretion rings.",
      badge: "Void Portal",
      badgeColor: "bg-purple-500/15 text-purple-400 border-purple-500/30",
      glowGradient: "from-purple-500/20 via-violet-600/10 to-card",
      equippedRing: "ring-2 ring-purple-500/50 border-purple-500/60 shadow-lg shadow-purple-500/20",
      color: "from-violet-600 via-purple-500 to-cyan-400"
    },
    {
      id: "border-electric-storm",
      name: "Electric Storm",
      desc: "High-voltage ionized aura with lightning strobes and electric arcs.",
      badge: "Hyper-Volt",
      badgeColor: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
      glowGradient: "from-cyan-500/20 via-sky-500/10 to-card",
      equippedRing: "ring-2 ring-cyan-500/50 border-cyan-500/60 shadow-lg shadow-cyan-500/20",
      color: "from-sky-400 via-cyan-400 to-blue-600"
    }
  ]

  const ALL_CURSORS = [
    {
      id: null,
      name: "None / Default",
      desc: "Standard clean pointer without trailing particle effects.",
      badge: "Classic",
      badgeColor: "bg-muted/80 text-muted-foreground border-border/60",
      glowGradient: "from-muted/10 via-card to-card",
      equippedRing: "ring-2 ring-primary/40 border-primary shadow-lg shadow-primary/10",
      color: "from-slate-400 to-slate-600",
      iconType: "default"
    },
    {
      id: "cursor-sparkles",
      name: "Cosmic Sparkles",
      desc: "Leaves a glittering tail of glowing cosmic star dust.",
      badge: "Enchanted",
      badgeColor: "bg-purple-500/15 text-purple-400 border-purple-500/30",
      glowGradient: "from-purple-500/15 via-blue-500/5 to-card",
      equippedRing: "ring-2 ring-purple-500/50 border-purple-500/60 shadow-lg shadow-purple-500/15",
      color: "from-blue-400 to-purple-500",
      iconType: "sparkles"
    },
    {
      id: "cursor-cyber-cross",
      name: "Cyber Cross Cursor",
      desc: "Futuristic tactical tracking crosshair HUD with radar ticks.",
      badge: "Sci-Fi HUD",
      badgeColor: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
      glowGradient: "from-emerald-500/15 via-green-500/5 to-card",
      equippedRing: "ring-2 ring-emerald-500/50 border-emerald-500/60 shadow-lg shadow-emerald-500/15",
      color: "from-green-400 to-emerald-600",
      iconType: "crosshair"
    },
    {
      id: "cursor-bubbles",
      name: "Bouncing Bubbles",
      desc: "Generates floating translucent bubble trails that bounce & pop.",
      badge: "Playful FX",
      badgeColor: "bg-sky-500/15 text-sky-400 border-sky-500/30",
      glowGradient: "from-sky-500/15 via-cyan-500/5 to-card",
      equippedRing: "ring-2 ring-sky-500/50 border-sky-500/60 shadow-lg shadow-sky-500/15",
      color: "from-cyan-300 via-sky-400 to-blue-500",
      iconType: "bubbles"
    },
    {
      id: "cursor-inferno",
      name: "Infernal Embers",
      desc: "Leaves a trail of drifting molten embers and rising heat sparks.",
      badge: "Elemental",
      badgeColor: "bg-orange-500/15 text-orange-400 border-orange-500/30",
      glowGradient: "from-orange-500/20 via-red-500/10 to-card",
      equippedRing: "ring-2 ring-orange-500/50 border-orange-500/60 shadow-lg shadow-orange-500/20",
      color: "from-orange-500 to-red-500",
      iconType: "inferno"
    },
    {
      id: "cursor-sakura",
      name: "Sakura Drift",
      desc: "Gently drifting cherry blossom petals that spin with cursor momentum.",
      badge: "Spring Breeze",
      badgeColor: "bg-pink-500/15 text-pink-400 border-pink-500/30",
      glowGradient: "from-pink-500/20 via-rose-500/10 to-card",
      equippedRing: "ring-2 ring-pink-500/50 border-pink-500/60 shadow-lg shadow-pink-500/20",
      color: "from-pink-400 to-rose-400",
      iconType: "sakura"
    },
    {
      id: "cursor-lightning",
      name: "Electric Arc",
      desc: "High-voltage crackling plasma arcs and ionized electric bolts.",
      badge: "Overclocked",
      badgeColor: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
      glowGradient: "from-cyan-500/20 via-blue-500/10 to-card",
      equippedRing: "ring-2 ring-cyan-500/50 border-cyan-500/60 shadow-lg shadow-cyan-500/20",
      color: "from-cyan-400 to-blue-500",
      iconType: "lightning"
    },
    {
      id: "cursor-matrix",
      name: "Quantum Matrix",
      desc: "Cascading digital mainframe glyphs that stream and dissolve.",
      badge: "Cyber Matrix",
      badgeColor: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
      glowGradient: "from-emerald-500/20 via-green-500/10 to-card",
      equippedRing: "ring-2 ring-emerald-500/50 border-emerald-500/60 shadow-lg shadow-emerald-500/20",
      color: "from-emerald-400 to-green-500",
      iconType: "matrix"
    }
  ]

  const unlockedBordersCount = ALL_BORDERS.filter(b => b.id !== null && inventory.includes(b.id)).length
  const unlockedCursorsCount = ALL_CURSORS.filter(c => c.id !== null && inventory.includes(c.id)).length

  return (
    <Card className="bg-card border-border shadow-xl">
      <CardHeader>
        <CardTitle className="font-outfit font-bold italic flex items-center gap-2">
          <Zap className="size-5 text-primary"/> Visual Effects & Performance
        </CardTitle>
        <CardDescription className="font-outfit text-muted-foreground">Customize animations, active styles, and rendering performance across the app</CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        
        {/* Toggle Controls */}
        <div className="space-y-4">
          <h3 className="font-outfit font-extrabold text-lg text-foreground border-b border-border/40 pb-2">Preferences</h3>
          
          <div className="flex items-center justify-between p-4 border border-border/50 rounded-lg bg-muted/20 gap-4">
            <div>
              <h4 className="font-bold font-outfit text-foreground flex items-center gap-2"><div className="size-2 rounded-full bg-green-500"></div>Animated Background</h4>
              <p className="text-sm text-muted-foreground font-outfit">Enable the interactive WebGL background in the Home Page.</p>
            </div>
            <button 
               onClick={handleBgToggle}
               className={`w-14 h-7 rounded-full transition-colors relative shrink-0 ${backgroundEnabled ? 'bg-primary' : 'bg-muted-foreground/30'}`}
            >
               <div className={`size-6 rounded-full bg-white absolute top-0.5 left-0.5 transition-transform duration-200 ${backgroundEnabled ? 'translate-x-7' : 'translate-x-0'}`}></div>
            </button>
          </div>

          <div className="flex items-center justify-between p-4 border border-border/50 rounded-lg bg-muted/20 gap-4">
            <div>
              <h4 className="font-bold font-outfit text-foreground flex items-center gap-2"><div className="size-2 rounded-full bg-blue-500"></div>Smooth Animations</h4>
              <p className="text-sm text-muted-foreground font-outfit">Enable buttery smooth scrolling (disable if experiencing lag).</p>
            </div>
            <button 
               onClick={handleSmoothScrollToggle}
               className={`w-14 h-7 rounded-full transition-colors relative shrink-0 ${smoothScrollEnabled ? 'bg-primary' : 'bg-muted-foreground/30'}`}
            >
               <div className={`size-6 rounded-full bg-white absolute top-0.5 left-0.5 transition-transform duration-200 ${smoothScrollEnabled ? 'translate-x-7' : 'translate-x-0'}`}></div>
            </button>
          </div>

          <div className="flex items-center justify-between p-4 border border-border/50 rounded-lg bg-muted/20 gap-4">
            <div>
              <h4 className="font-bold font-outfit text-foreground flex items-center gap-2"><div className="size-2 rounded-full bg-purple-500"></div>Glassmorphism Effects</h4>
              <p className="text-sm text-muted-foreground font-outfit">Enable high-quality blur filters (disable on weak mobile devices).</p>
            </div>
            <button 
               onClick={handleGlassmorphismToggle}
               className={`w-14 h-7 rounded-full transition-colors relative shrink-0 ${glassmorphismEnabled ? 'bg-primary' : 'bg-muted-foreground/30'}`}
            >
               <div className={`size-6 rounded-full bg-white absolute top-0.5 left-0.5 transition-transform duration-200 ${glassmorphismEnabled ? 'translate-x-7' : 'translate-x-0'}`}></div>
            </button>
          </div>
        </div>

        {/* Performance Mode */}
        <div className="p-4 border border-border/50 rounded-lg bg-muted/20">
          <h4 className="font-bold mb-4 font-outfit text-foreground">System Performance Mode</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <button type="button" onClick={() => handlePerfModeChange('performance')} className={`p-4 border-2 rounded-lg flex flex-col items-center gap-2 transition-all ${performanceMode === 'performance' ? 'border-primary bg-primary/10 text-primary' : 'border-border/50 hover:border-primary/50 text-muted-foreground'}`}>
               <Zap className="size-6" />
               <span className="font-bold font-outfit">Performance Mode</span>
               <span className="text-xs text-center opacity-80 font-outfit">Best visuals, higher battery usage</span>
             </button>
             <button type="button" onClick={() => handlePerfModeChange('power-save')} className={`p-4 border-2 rounded-lg flex flex-col items-center gap-2 transition-all ${performanceMode === 'power-save' ? 'border-amber-500 bg-amber-500/10 text-amber-500' : 'border-border/50 hover:border-amber-500/50 text-muted-foreground'}`}>
               <Laptop className="size-6" />
               <span className="font-bold font-outfit">Power Save Mode</span>
               <span className="text-xs text-center opacity-80 font-outfit">Disables heavy animations, saves battery</span>
             </button>
          </div>
        </div>

        {/* --- 1. EQUIPPED AVATAR BORDERS (REDESIGNED 4-COL SHOWCASE) --- */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/40 pb-3">
            <div>
              <h3 className="font-outfit font-extrabold text-lg text-foreground flex items-center gap-2">
                <Award className="size-5 text-amber-500" /> Equipped Avatar Border
              </h3>
              <p className="text-xs text-muted-foreground font-outfit mt-0.5">
                Choose your active animated border frame shown on your profile and discussions
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center gap-1.5 shadow-2xs">
                <Sparkles className="size-3" />
                {unlockedBordersCount} of {ALL_BORDERS.length - 1} unlocked
              </span>
              <Link 
                href="/store"
                className="text-[11px] font-bold text-primary hover:text-primary/80 flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 hover:bg-primary/15 transition-colors"
              >
                Browse Store <ArrowUpRight className="size-3" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ALL_BORDERS.map((border) => {
              const isOwned = border.id === null || inventory.includes(border.id)
              const isEquipped = equippedBorder === border.id

              return (
                <div
                  key={border.id || 'default'}
                  onClick={() => {
                    if (isOwned) {
                      handleEquipBorder(border.id)
                    }
                  }}
                  className={cn(
                    "group relative rounded-2xl border p-4 transition-all duration-300 flex flex-col justify-between overflow-hidden select-none",
                    isOwned ? "cursor-pointer" : "cursor-default opacity-85",
                    isEquipped
                      ? cn("bg-card/90", border.equippedRing)
                      : "bg-card/40 border-border/60 hover:border-primary/40 hover:bg-card/70 hover:shadow-md hover:-translate-y-0.5"
                  )}
                >
                  {/* Ambient Background Glow */}
                  <div className={`absolute inset-0 bg-gradient-to-b ${border.glowGradient} opacity-50 pointer-events-none`} />

                  {/* Top Bar: Tier Badge & Equipped Status */}
                  <div className="relative z-10 flex items-center justify-between gap-2 mb-2">
                    <span className={cn("text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border shadow-2xs", border.badgeColor)}>
                      {border.badge}
                    </span>
                    {isEquipped ? (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary text-primary-foreground flex items-center gap-1 shadow-xs">
                        <Check className="size-3" /> Equipped
                      </span>
                    ) : isOwned ? (
                      <span className="text-[10px] text-muted-foreground group-hover:text-primary font-semibold transition-colors flex items-center gap-1">
                        <CircleDot className="size-3 text-muted-foreground/40 group-hover:text-primary" />
                        Equip
                      </span>
                    ) : (
                      <span className="text-[10px] text-amber-500/90 font-bold flex items-center gap-1">
                        <Lock className="size-3" /> Store
                      </span>
                    )}
                  </div>

                  {/* Center Stage: Live Animated Mini-Avatar Preview */}
                  <div className="relative z-10 py-3 flex items-center justify-center">
                    <div className="relative group-hover:scale-105 transition-transform duration-300">
                      <AvatarBorder borderId={border.id} className="size-16 sm:size-18">
                        <div className="size-16 sm:size-18 rounded-full overflow-hidden bg-muted/80 flex items-center justify-center select-none shadow-sm">
                          {userAvatar ? (
                            <img src={userAvatar} alt={username} className="size-full object-cover" />
                          ) : (
                            <div className="size-full bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center font-bold text-primary text-base">
                              {(username || 'U')[0].toUpperCase()}
                            </div>
                          )}
                        </div>
                      </AvatarBorder>
                    </div>
                  </div>

                  {/* Bottom Info: Title, Description & Action Button */}
                  <div className="relative z-10 mt-2 pt-3 border-t border-border/40 flex flex-col gap-2.5">
                    <div>
                      <h5 className="font-outfit font-extrabold text-sm text-foreground flex items-center gap-1.5">
                        {border.name}
                      </h5>
                      <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2 mt-0.5">
                        {border.desc}
                      </p>
                    </div>

                    {/* Action Button */}
                    {isEquipped ? (
                      <div className="w-full py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm">
                        <Check className="size-3.5" /> Active Frame
                      </div>
                    ) : isOwned ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleEquipBorder(border.id)
                        }}
                        className="w-full py-1.5 rounded-xl border border-border/80 bg-background/60 hover:bg-primary hover:text-primary-foreground hover:border-primary text-foreground text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                      >
                        Equip Frame
                      </button>
                    ) : (
                      <Link
                        href="/store"
                        onClick={(e) => e.stopPropagation()}
                        className="w-full py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Lock className="size-3" /> Unlock in Store
                      </Link>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* --- 2. EQUIPPED CURSOR TRAILS (REDESIGNED 4-COL SHOWCASE) --- */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/40 pb-3">
            <div>
              <h3 className="font-outfit font-extrabold text-lg text-foreground flex items-center gap-2">
                <Sparkles className="size-5 text-indigo-400" /> Equipped Cursor Trail
              </h3>
              <p className="text-xs text-muted-foreground font-outfit mt-0.5">
                Customize your pointer with dynamic interactive particle trails across Chameleon
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 flex items-center gap-1.5 shadow-2xs">
                <Sparkles className="size-3" />
                {unlockedCursorsCount} of {ALL_CURSORS.length - 1} unlocked
              </span>
              <Link 
                href="/store"
                className="text-[11px] font-bold text-primary hover:text-primary/80 flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 hover:bg-primary/15 transition-colors"
              >
                Browse Store <ArrowUpRight className="size-3" />
              </Link>
            </div>
          </div>

          {isPowerSave && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-500 rounded-xl text-xs font-outfit flex items-center gap-2">
              <Laptop className="size-4 shrink-0" />
              <span>Cursor trails are currently suspended to preserve battery life because Power Save Mode is active.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ALL_CURSORS.map((cursor) => {
              const isOwned = cursor.id === null || inventory.includes(cursor.id)
              const isEquipped = equippedCursor === cursor.id

              return (
                <div
                  key={cursor.id || 'default'}
                  onClick={() => {
                    if (isOwned) {
                      handleEquipCursor(cursor.id)
                    }
                  }}
                  className={cn(
                    "group relative rounded-2xl border p-4 transition-all duration-300 flex flex-col justify-between overflow-hidden select-none",
                    isOwned ? "cursor-pointer" : "cursor-default opacity-85",
                    isEquipped
                      ? cn("bg-card/90", cursor.equippedRing)
                      : "bg-card/40 border-border/60 hover:border-primary/40 hover:bg-card/70 hover:shadow-md hover:-translate-y-0.5"
                  )}
                >
                  {/* Ambient Background Glow */}
                  <div className={`absolute inset-0 bg-gradient-to-b ${cursor.glowGradient} opacity-50 pointer-events-none`} />

                  {/* Top Bar: Category Badge & Equipped Status */}
                  <div className="relative z-10 flex items-center justify-between gap-2 mb-2">
                    <span className={cn("text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border shadow-2xs", cursor.badgeColor)}>
                      {cursor.badge}
                    </span>
                    {isEquipped ? (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary text-primary-foreground flex items-center gap-1 shadow-xs">
                        <Check className="size-3" /> Equipped
                      </span>
                    ) : isOwned ? (
                      <span className="text-[10px] text-muted-foreground group-hover:text-primary font-semibold transition-colors flex items-center gap-1">
                        <CircleDot className="size-3 text-muted-foreground/40 group-hover:text-primary" />
                        Equip
                      </span>
                    ) : (
                      <span className="text-[10px] text-amber-500/90 font-bold flex items-center gap-1">
                        <Lock className="size-3" /> Store
                      </span>
                    )}
                  </div>

                  {/* Center Stage: Interactive Animated Visualizer */}
                  <div className="relative z-10 py-3 flex items-center justify-center">
                    <div className="size-16 sm:size-18 rounded-2xl bg-muted/40 border border-border/60 flex items-center justify-center relative overflow-hidden shadow-inner group-hover:scale-105 transition-transform duration-300">
                      <div className={`absolute inset-0 bg-gradient-to-br ${cursor.glowGradient} opacity-60`} />

                      {cursor.iconType === 'default' && (
                        <div className="relative flex items-center justify-center">
                          <MousePointer2 className="size-7 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:-translate-x-0.5" />
                        </div>
                      )}

                      {cursor.iconType === 'sparkles' && (
                        <div className="relative flex items-center justify-center">
                          <Sparkles className="size-7 text-purple-400 animate-pulse" />
                          <span className="absolute -top-1.5 -right-1.5 size-2 rounded-full bg-blue-400 animate-ping opacity-75" />
                          <span className="absolute -bottom-1 -left-1.5 size-1.5 rounded-full bg-purple-300 animate-pulse" />
                        </div>
                      )}

                      {cursor.iconType === 'crosshair' && (
                        <div className="relative flex items-center justify-center">
                          <Crosshair className="size-7 text-emerald-400 group-hover:rotate-45 transition-transform duration-500" />
                          <div className="absolute inset-1 rounded-full border border-emerald-500/30 animate-ping opacity-35 pointer-events-none" />
                        </div>
                      )}

                      {cursor.iconType === 'bubbles' && (
                        <div className="relative flex items-center justify-center size-full">
                          <div className="absolute size-4 rounded-full bg-cyan-400/40 border border-cyan-300/80 top-2 left-2 animate-bounce" style={{ animationDuration: '2.4s' }} />
                          <div className="absolute size-5 rounded-full bg-sky-400/40 border border-sky-300/80 bottom-2 right-2 animate-bounce" style={{ animationDuration: '3.1s' }} />
                          <div className="absolute size-3 rounded-full bg-blue-300/40 border border-blue-200/80 top-2.5 right-3 animate-pulse" />
                          <CircleDot className="size-5 text-sky-400 relative z-10" />
                        </div>
                      )}

                      {cursor.iconType === 'inferno' && (
                        <div className="relative flex items-center justify-center">
                          <Flame className="size-7 text-orange-500 animate-pulse" />
                          <span className="absolute -top-1.5 -right-1.5 size-1.5 rounded-full bg-yellow-400 animate-ping opacity-80" />
                          <span className="absolute -bottom-1 -left-1 size-2 rounded-full bg-red-500 animate-pulse" />
                        </div>
                      )}

                      {cursor.iconType === 'sakura' && (
                        <div className="relative flex items-center justify-center">
                          <Flower2 className="size-7 text-pink-400 animate-spin" style={{ animationDuration: '8s' }} />
                          <span className="absolute -top-1.5 -right-1.5 size-1.5 rounded-full bg-rose-300 animate-ping opacity-75" />
                          <span className="absolute -bottom-1 -left-1 size-2 rounded-full bg-pink-500/40 animate-pulse" />
                        </div>
                      )}

                      {cursor.iconType === 'lightning' && (
                        <div className="relative flex items-center justify-center">
                          <Zap className="size-7 text-cyan-400 animate-bounce" style={{ animationDuration: '1.4s' }} />
                          <div className="absolute inset-0 rounded-full border border-cyan-400/40 animate-ping opacity-40 pointer-events-none" />
                        </div>
                      )}

                      {cursor.iconType === 'matrix' && (
                        <div className="relative flex items-center justify-center font-mono font-black text-emerald-400">
                          <Terminal className="size-7 text-emerald-400" />
                          <span className="absolute -bottom-1.5 text-[9px] text-emerald-300 font-mono tracking-tighter animate-pulse">0101</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Info: Title, Description & Action Button */}
                  <div className="relative z-10 mt-2 pt-3 border-t border-border/40 flex flex-col gap-2.5">
                    <div>
                      <h5 className="font-outfit font-extrabold text-sm text-foreground flex items-center gap-1.5">
                        {cursor.name}
                      </h5>
                      <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2 mt-0.5">
                        {cursor.desc}
                      </p>
                    </div>

                    {/* Action Button */}
                    {isEquipped ? (
                      <div className="w-full py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm">
                        <Check className="size-3.5" /> Active Trail
                      </div>
                    ) : isOwned ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleEquipCursor(cursor.id)
                        }}
                        className="w-full py-1.5 rounded-xl border border-border/80 bg-background/60 hover:bg-primary hover:text-primary-foreground hover:border-primary text-foreground text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                      >
                        Equip Trail
                      </button>
                    ) : (
                      <Link
                        href="/store"
                        onClick={(e) => e.stopPropagation()}
                        className="w-full py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Lock className="size-3" /> Unlock in Store
                      </Link>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        
        {/* Footer Synchronized Badge */}
        <div className="pt-2 flex items-center justify-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-muted/30 border border-border/50 text-xs text-muted-foreground font-outfit shadow-2xs">
            <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
            <span>Settings and equipped cosmetics are applied instantly and synchronized across your session</span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function GlobalClockWidget({
  timeFormat,
  showSeconds,
  showDate,
  toggleTimeFormat,
}: {
  timeFormat: '12h' | '24h'
  showSeconds: boolean
  showDate: boolean
  toggleTimeFormat: () => void
}) {
  const [currentTime, setCurrentTime] = useState<Date | null>(null)

  useEffect(() => {
    setCurrentTime(new Date())
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const formattedTime = useMemo(() => {
    if (!currentTime) return '--:--'
    const timeString = currentTime.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: showSeconds ? '2-digit' : undefined,
      hour12: timeFormat === '12h'
    })
    
    if (showDate) {
      const dateString = currentTime.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      })
      return `${dateString} • ${timeString}`
    }
    
    return timeString
  }, [currentTime, showSeconds, showDate, timeFormat])

  return (
    <div className="hidden md:flex items-center gap-4 bg-muted/40 p-2 rounded-2xl border border-border/50">
      <div className="px-4 text-center border-r border-border/50">
        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground font-bold mb-0.5">Global Clock</p>
        <p className="text-lg font-bold font-mono text-primary tabular-nums" suppressHydrationWarning>
          {formattedTime}
        </p>
      </div>
      <Button 
        onClick={toggleTimeFormat}
        variant="ghost" 
        size="sm" 
        className="rounded-xl font-bold font-outfit text-xs px-3 hover:bg-primary/10 hover:text-primary transition-all"
      >
        Switch to {timeFormat === '12h' ? '24h' : '12h'}
      </Button>
    </div>
  )
}

export default function ProfilePage() {
  const { colorTheme } = useColorTheme()
  const [userSubjects, setUserSubjects] = useState<any[]>([])
  const [subjectsWithDbQuizzes, setSubjectsWithDbQuizzes] = useState<Set<string>>(new Set())
  const [userDepartmentKey, setUserDepartmentKey] = useState<string>('computing-data-sciences')
  const [subjectsLoading, setSubjectsLoading] = useState(true)
  const [userData, setUserData] = useState<any>(null)
  const [registrations, setRegistrations] = useState<{ lastUpdated: string; courses: string[] }>({ lastUpdated: '', courses: [] })
  const [allDepartmentSubjects, setAllDepartmentSubjects] = useState<any[]>([])
  const [isRegisterDialogOpen, setIsRegisterDialogOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [tempSelectedCourses, setTempSelectedCourses] = useState<string[]>([])
  const [quizData, setQuizData] = useState<any[]>([])
  const [paginatedData, setPaginatedData] = useState<any[]>([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editForm, setEditForm] = useState({
    username: "",
    age: ""
  })
  const [validationErrors, setValidationErrors] = useState<{
    username?: string;
    age?: string;
    general?: string;
  }>({})
  const { addToast } = useToast()
  const [isSaving, setIsSaving] = useState(false)
  const router = useRouter()
  const addNotification = useAddNotification()
  const [timeFormat, setTimeFormat] = useState<'12h' | '24h'>('12h')
  const [showSeconds, setShowSeconds] = useState<boolean>(true)
  const [showDate, setShowDate] = useState<boolean>(true)
  const [userReports, setUserReports] = useState<UserReport[]>([])
  const [loadingReports, setLoadingReports] = useState(false)
  const [reportsFetched, setReportsFetched] = useState(false)
  const [isReportModalOpen, setIsReportModalOpen] = useState(false)

  const refreshUserReports = async (authId?: string) => {
    const id = authId || userData?.auth_id
    if (!id) return
    setLoadingReports(true)
    try {
      const reports = await getUserReports(id)
      if (!Array.isArray(reports)) {
        // A tab opened before a deployment can call a Server Action ID that
        // no longer exists; Next resolves it as undefined instead of
        // throwing. Reload once to pick up the fresh bundle rather than
        // crashing on userReports.filter, and never loop.
        let alreadyReloaded = true
        try {
          const lastReload = Number(sessionStorage.getItem('chameleon-stale-bundle-reload') || 0)
          alreadyReloaded = Date.now() - lastReload < 10 * 60 * 1000
          if (!alreadyReloaded) sessionStorage.setItem('chameleon-stale-bundle-reload', String(Date.now()))
        } catch { /* storage unavailable: fall through to empty state */ }
        if (!alreadyReloaded) {
          window.location.reload()
          return
        }
        setUserReports([])
        setReportsFetched(true)
        return
      }
      setUserReports(reports)
      setReportsFetched(true)
    } catch (err) {
      console.error("Error refreshing reports:", err)
    } finally {
      setLoadingReports(false)
    }
  }


  useEffect(() => {
    // Sync time format and settings with storage
    const savedFormat = localStorage.getItem('chameleon_time_format') as '12h' | '24h'
    if (savedFormat) setTimeFormat(savedFormat)
    
    const savedSeconds = localStorage.getItem('chameleon_show_seconds')
    if (savedSeconds !== null) setShowSeconds(savedSeconds === 'true')
    
    const savedDate = localStorage.getItem('chameleon_show_date')
    if (savedDate !== null) setShowDate(savedDate === 'true')
    
    // Listen for storage changes from other tabs
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'chameleon_time_format') setTimeFormat(e.newValue as '12h' | '24h')
      if (e.key === 'chameleon_show_seconds') setShowSeconds(e.newValue === 'true')
      if (e.key === 'chameleon_show_date') setShowDate(e.newValue === 'true')
    }
    window.addEventListener('storage', handleStorageChange)

    return () => {
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [])

  // Disable body scroll when registrations dialog is open
  useEffect(() => {
    if (isRegisterDialogOpen) {
      document.body.style.overflow = 'hidden'
      document.documentElement.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
      document.documentElement.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
      document.documentElement.style.overflow = 'unset'
    }
  }, [isRegisterDialogOpen])

  const toggleTimeFormat = () => {
    const newFormat = timeFormat === '12h' ? '24h' : '12h'
    setTimeFormat(newFormat)
    localStorage.setItem('chameleon_time_format', newFormat)
    window.dispatchEvent(new Event('chameleon_time_settings_changed'))
    addToast(`Clock format switched to ${newFormat}`, "success")
  }

  const toggleShowSeconds = () => {
    const newValue = !showSeconds
    setShowSeconds(newValue)
    localStorage.setItem('chameleon_show_seconds', String(newValue))
    window.dispatchEvent(new Event('chameleon_time_settings_changed'))
    addToast(`Seconds display ${newValue ? 'enabled' : 'disabled'}`, "success")
  }

  const toggleShowDate = () => {
    const newValue = !showDate
    setShowDate(newValue)
    localStorage.setItem('chameleon_show_date', String(newValue))
    window.dispatchEvent(new Event('chameleon_time_settings_changed'))
    addToast(`Date display ${newValue ? 'enabled' : 'disabled'}`, "success")
  }

  useEffect(() => {
    const loadProfileData = async () => {
      const session = await getStudentSession(true)
      if (!session) {
        setIsRedirecting(true)
        router.push("/auth/signin")
        return
      }

      setUserData(session)
      // Initialize edit form with current data
      setEditForm({
        username: session.username || "",
        age: String(session.age || "")
      })

      const supabase = createBrowserClient()

      // Check and reset registrations if expired
      let currentReg = session.Registrations
      const resetResult = checkAndResetRegistrations(currentReg)
      if (resetResult) {
        console.log("⏰ Registrations expired or uninitialized. Resetting...")
        await supabase
          .from("chameleons")
          .update({ Registrations: resetResult })
          .eq("auth_id", session.auth_id)
        currentReg = resetResult

        // Also update local cached session
        try {
          const cached = { data: { ...session, Registrations: resetResult }, timestamp: Date.now() }
          sessionStorage.setItem('chameleon_user_cache', JSON.stringify(cached))
        } catch (e) {
          console.error("Failed to update cache", e)
        }
      }

      const activeReg = {
        lastUpdated: currentReg?.lastUpdated || new Date().toISOString(),
        courses: currentReg?.courses || []
      }
      setRegistrations(activeReg)

      // Lazy load user subjects using department-data-accessor
      try {
        const accessor = await import('@/lib/department-data-accessor')
        const key = await accessor.resolveDepartmentKey(session.specialization || '') || 'computing-data-sciences'
        setUserDepartmentKey(key)
        
        const dept = await accessor.getDepartment(key)
        if (dept) {
          // Gather all subjects in department (core + faculty electives + program electives)
          const allSubjects: any[] = []
          Object.entries(dept.levels).forEach(([levelNum, levelData]) => {
            const num = Number(levelNum)
            if (levelData.subjects) {
              if (levelData.subjects.term1) {
                levelData.subjects.term1.forEach(s => {
                  allSubjects.push({ ...s, level: num, term: 'term1', category: 'compulsory' })
                })
              }
              if (levelData.subjects.term2) {
                levelData.subjects.term2.forEach(s => {
                  allSubjects.push({ ...s, level: num, term: 'term2', category: 'compulsory' })
                })
              }
            }
          })

          // Add Faculty Electives
          const { FACULTY_ELECTIVE_COURSES, getProgramElectivesForDepartment } = await import('@/lib/electives-data')
          if (Array.isArray(FACULTY_ELECTIVE_COURSES)) {
            FACULTY_ELECTIVE_COURSES.forEach(s => {
              allSubjects.push({
                ...s,
                level: 'elective',
                term: 'elective',
                category: 'faculty'
              })
            })
          }

          // Add Program Electives
          const progElectives = getProgramElectivesForDepartment(key)
          if (Array.isArray(progElectives)) {
            progElectives.forEach(s => {
              allSubjects.push({
                ...s,
                level: 'elective',
                term: 'elective',
                category: 'program'
              })
            })
          }

          setAllDepartmentSubjects(allSubjects)

          // Map user's registered courses in saved order
          const courseIds = activeReg.courses || []
          const orderedSubjects = courseIds
            .map((id: string) => allSubjects.find(s => s.id === id))
            .filter(Boolean)
          
          setUserSubjects(orderedSubjects)
          setTempSelectedCourses(courseIds)
        } else {
          setAllDepartmentSubjects([])
          setUserSubjects([])
          setTempSelectedCourses([])
        }
      } catch (err) {
        console.error("Error loading subjects:", err)
        setUserSubjects([])
      } finally {
        setSubjectsLoading(false)
      }

      // Get ALL quiz attempts for stats computation
      const { count: totalQuizCount } = await supabase
        .from("quiz_data")
        .select('*', { count: 'exact', head: true })
        .eq("auth_id", session.auth_id)

      // Get user's last 5 quizzes for display (paginated)
      const { data: pageData, error: pageError } = await supabase
        .from("quiz_data")
        .select('*')
        .eq("auth_id", session.auth_id)
        .order("solved_at", { ascending: false })
        .range(0, 4)

      if (pageError) {
        console.error("Error loading quiz data:", pageError)
      }

      setQuizData(pageData || [])
      setPaginatedData(pageData || [])
      setHasMore((pageData?.length || 0) === 5 && (totalQuizCount || 0) > 5)
      setPage(0)

      // Query which subjects have quizzes in the database
      try {
        const { data: dbQuizSubjects } = await supabase
          .from("quiz_department")
          .select("subject_id")
        if (dbQuizSubjects && dbQuizSubjects.length > 0) {
          const subSet = new Set<string>(dbQuizSubjects.map((q: any) => q.subject_id).filter(Boolean))
          setSubjectsWithDbQuizzes(subSet)
        }
      } catch (e) {
        console.error("Failed to load quiz subjects from DB:", e)
      }

      setLoading(false)
    }

    loadProfileData()
  }, [router])

  const loadMoreQuizzes = async () => {
    if (!userData || !userData.auth_id || loadingMore || !hasMore) return
    setLoadingMore(true)
    
    const nextPage = page + 1
    const supabase = createBrowserClient()
    const { data: moreData, error } = await supabase
      .from("quiz_data")
      .select('*')
      .eq("auth_id", userData.auth_id)
      .order("solved_at", { ascending: false })
      .range(nextPage * 5, (nextPage + 1) * 5 - 1)
      
    if (moreData && moreData.length > 0) {
      setPaginatedData(prev => [...prev, ...moreData])
      setPage(nextPage)
      setHasMore(moreData.length === 5)
    } else {
      setHasMore(false)
    }
    setLoadingMore(false)
  }

  const handleLogout = async () => {
    if (typeof window !== 'undefined') {
      localStorage.clear()
      sessionStorage.clear()
      
      document.cookie.split(";").forEach((c) => {
        const eqPos = c.indexOf("=")
        const name = eqPos > -1 ? c.substr(0, eqPos) : c
        document.cookie = `${name.trim()}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`
        document.cookie = `${name.trim()}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;domain=${window.location.hostname}`
        document.cookie = `${name.trim()}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;domain=.${window.location.hostname}`
      })
      
      const supabase = createBrowserClient()
      await supabase.auth.signOut({ scope: 'global' })
      window.location.href = '/'
    }
  }

  const handleEdit = () => {
    setIsEditing(true)
  }

  const handleCancelEdit = () => {
    setEditForm({
      username: userData.username,
      age: userData.age.toString()
    })
    setIsEditing(false)
    setValidationErrors({})
  }

  const validateForm = () => {
    const errors: { username?: string; age?: string; general?: string } = {}

    const hasUsernameChanged = editForm.username.trim() !== userData.username
    const hasAgeChanged = parseInt(editForm.age) !== userData.age

    if (!hasUsernameChanged && !hasAgeChanged) {
      errors.general = "At least one field must be changed to save"
    }

    if (!editForm.username.trim()) {
      errors.username = "Username is required"
    } else if (editForm.username.trim().length < 3) {
      errors.username = "Username must be at least 3 characters long"
    }

    const ageNum = parseInt(editForm.age)
    if (!editForm.age.trim()) {
      errors.age = "Age is required"
    } else if (isNaN(ageNum) || ageNum < 1) {
      errors.age = "Please enter a valid age"
    } else if (ageNum > 99) {
      errors.age = "Age cannot exceed 99 years"
    }

    setValidationErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSaveEdit = async () => {
    if (!validateForm()) {
      addToast("Please fix the validation errors before saving.", "error")
      return
    }

    setIsSaving(true)
    const supabase = createBrowserClient()
    
    try {
      const { data, error } = await supabase
        .from("chameleons")
        .update({
          username: editForm.username.trim(),
          age: parseInt(editForm.age)
        })
        .eq("auth_id", userData.auth_id)
        .select()

      if (error) {
        console.error("Error updating profile:", error)
        addToast("Failed to update profile. Please try again.", "error")
        return
      }

      if (data && data.length > 0) {
        const updatedUserData = { ...userData, ...data[0] }
        setUserData(updatedUserData)
        setIsEditing(false)
        setValidationErrors({})
        addToast("Profile updated successfully!", "success")
        
        addNotification(
          userData.auth_id,
          "Profile Updated",
          "System",
          "success",
          "Your profile information has been successfully updated!",
          "false"
        )
      }
    } catch (error) {
      console.error("Error updating profile:", error)
      addToast("Failed to update profile. Please try again.", "error")
    } finally {
      setIsSaving(false)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setEditForm(prev => ({
      ...prev,
      [name]: value
    }))

    if (validationErrors[name as keyof typeof validationErrors]) {
      setValidationErrors(prev => ({
        ...prev,
        [name]: undefined
      }))
    }
  }

  const handleSaveRegistrations = async (newCourses: string[]) => {
    if (!userData) return
    setIsSaving(true)
    const supabase = createBrowserClient()
    
    const newReg = {
      lastUpdated: new Date().toISOString(),
      courses: newCourses
    }

    try {
      const { error } = await supabase
        .from("chameleons")
        .update({ Registrations: newReg })
        .eq("auth_id", userData.auth_id)

      if (error) {
        console.error("Error saving registrations:", error)
        addToast("Failed to save course registrations. Please try again.", "error")
        return
      }

      setRegistrations(newReg)
      const orderedSubjects = newCourses
        .map(id => allDepartmentSubjects.find(s => s.id === id))
        .filter(Boolean)
      setUserSubjects(orderedSubjects)
      setTempSelectedCourses(newCourses)
      
      // Update local storage cached session
      try {
        const cachedSession = sessionStorage.getItem('chameleon_user_cache')
        if (cachedSession) {
          const parsed = JSON.parse(cachedSession)
          parsed.data.Registrations = newReg
          sessionStorage.setItem('chameleon_user_cache', JSON.stringify(parsed))
        }
      } catch (e) {
        console.error("Failed to update cache", e)
      }

      addToast("Course registrations updated successfully!", "success")
      
      addNotification(
        userData.auth_id,
        "Registrations Updated",
        "System",
        "success",
        "Your registered subjects and arrangement have been saved successfully.",
        "false"
      )
    } catch (err) {
      console.error("Error saving registrations:", err)
      addToast("Failed to save registrations.", "error")
    } finally {
      setIsSaving(false)
      setIsRegisterDialogOpen(false)
    }
  }

  const handleMoveSubject = async (index: number, direction: 'up' | 'down') => {
    const newCourses = [...registrations.courses]
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    
    if (targetIndex < 0 || targetIndex >= newCourses.length) return
    
    // Swap elements
    const temp = newCourses[index]
    newCourses[index] = newCourses[targetIndex]
    newCourses[targetIndex] = temp
    
    await handleSaveRegistrations(newCourses)
  }

  const handleRemoveSubject = async (subjectId: string) => {
    const newCourses = registrations.courses.filter(id => id !== subjectId)
    await handleSaveRegistrations(newCourses)
  }

  // Show loading while checking authentication or redirecting
  if (loading || isRedirecting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (!userData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <h2 className="text-xl font-bold text-foreground mb-4">User not found</h2>
          <Button asChild>
            <Link href="/auth/signin">Go to Login</Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-background font-outfit">
      <main className="flex-1 py-12">
        <div className="container px-4 md:px-6 mt-8 mx-auto max-w-6xl">
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6"
          >
            <div>
              <h1 className="text-3xl font-bold tracking-tight mb-2 font-outfit text-foreground items-center flex gap-3">
                <Button 
                  onClick={() => window.history.back()}
                  variant="outline"
                  size="icon"
                  className="rounded-full h-8 w-8 text-muted-foreground mr-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                Settings
              </h1>
              <p className="text-muted-foreground font-outfit">
                Manage your account identity, security preferences, and themes.
              </p>
            </div>
            
            <GlobalClockWidget
              timeFormat={timeFormat}
              showSeconds={showSeconds}
              showDate={showDate}
              toggleTimeFormat={toggleTimeFormat}
            />
          </motion.div>

          <Tabs
            defaultValue="profile"
            className="space-y-6"
            onValueChange={(tab) => {
              if (tab === 'reports' && !reportsFetched && userData?.auth_id) {
                refreshUserReports(userData.auth_id)
              }
            }}
          >
            <TabsList className="grid w-full grid-cols-3 sm:grid-cols-6 lg:w-auto lg:inline-grid bg-muted/70 dark:bg-muted/40 border border-border/50 h-auto p-1 gap-1 rounded-full">
              <TabsTrigger
                value="profile"
                className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 font-outfit py-2 md:py-1.5 rounded-full transition-all text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-primary/40 font-medium"
              >
                <User className="size-5 md:size-4 shrink-0" />
                <span className="hidden md:inline">Profile</span>
              </TabsTrigger>
              <TabsTrigger
                value="academic"
                className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 font-outfit py-2 md:py-1.5 rounded-full transition-all text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-primary/40 font-medium"
              >
                <BookOpen className="size-5 md:size-4 shrink-0" />
                <span className="hidden md:inline">Academic Tracking</span>
              </TabsTrigger>
              <TabsTrigger
                value="appearance"
                className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 font-outfit py-2 md:py-1.5 rounded-full transition-all text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-primary/40 font-medium"
              >
                <Palette className="size-5 md:size-4 shrink-0" />
                <span className="hidden md:inline">Appearance</span>
              </TabsTrigger>
              <TabsTrigger
                value="visuals"
                className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 font-outfit py-2 md:py-1.5 rounded-full transition-all text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-primary/40 font-medium"
              >
                <Zap className="size-5 md:size-4 shrink-0" />
                <span className="hidden md:inline">Visual Effects</span>
              </TabsTrigger>
              <TabsTrigger
                value="reports"
                onClick={() => {
                  if (!reportsFetched && userData?.auth_id) {
                    refreshUserReports(userData.auth_id)
                  }
                }}
                className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 font-outfit py-2 md:py-1.5 rounded-full transition-all text-sky-500 hover:text-sky-400 data-[state=active]:bg-sky-500 data-[state=active]:text-white data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-sky-400/40 font-medium relative"
              >
                <LifeBuoy className="size-5 md:size-4 shrink-0" />
                <span className="hidden md:inline">Reports & Issues</span>
                {reportsFetched && userReports.filter(r => r.status === 'open' || r.status === 'in_progress').length > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-500 border border-amber-500/30">
                    {userReports.filter(r => r.status === 'open' || r.status === 'in_progress').length}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="professional"
                className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 font-outfit py-2 md:py-1.5 rounded-full transition-all text-red-500 hover:text-red-400 data-[state=active]:bg-red-500 data-[state=active]:text-white data-[state=active]:shadow-sm border border-transparent data-[state=active]:border-red-400/40 font-medium"
              >
                <Shield className="size-5 md:size-4 shrink-0" />
                <span className="hidden md:inline">Security</span>
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: Profile */}
            <TabsContent value="profile" className="space-y-6 outline-none">
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.4 }}
                className="space-y-6"
              >
                {/* Profile Header Image Display */}
                <div className="flex flex-col md:flex-row md:items-center justify-between p-6 rounded-lg bg-card border border-border shadow-md gap-4">
                <div className="flex items-center gap-4">
                  <AvatarBorder isAdmin={userData.is_admin} className="shadow-lg">
                    <div className={`${userData.is_admin ? 'w-24 h-24' : 'w-20 h-20'} bg-primary/20 rounded-full flex items-center justify-center`}>
                      <div className="w-full h-full rounded-full overflow-hidden bg-background flex items-center justify-center">
                        {userData.profile_image ? (
                          <Image
                            src={userData.profile_image}
                            alt="Profile"
                            width={96}
                            height={96}
                            unoptimized
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-10 h-10 text-primary" />
                        )}
                      </div>
                    </div>
                  </AvatarBorder>
                  <div className="space-y-1">
                    <h3 className="font-outfit font-extrabold text-2xl text-foreground">{userData.username}</h3>
                    <p className="text-sm text-muted-foreground font-outfit">Identity synchronizer active</p>
                    {userData.is_super_admin && (
                      <div className="flex items-center gap-2 mt-1">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-500/10 text-red-500 border border-red-500/20">
                          <Shield className="w-3 h-3 animate-pulse text-red-500" />
                          Super Admin Mode
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                
                <div className="flex flex-col md:flex-row items-center gap-4">
                  <div className="flex items-center gap-3 px-4 py-2 rounded-full bg-yellow-500/10 border border-yellow-500/20 text-yellow-600 dark:text-yellow-400 font-bold">
                    <Coins className="w-4 h-4" />
                    <span>{userData.coins?.toLocaleString() || 0} Coins</span>
                  </div>
                  {userData.is_super_admin && (
                    <Button asChild className="rounded-full shadow-md font-outfit bg-gradient-to-r from-primary to-secondary text-primary-foreground font-bold hover:brightness-105 active:scale-95 transition-all">
                      <Link href="/admin">
                        <Shield className="w-4 h-4 mr-2" />
                        Admin Console
                      </Link>
                    </Button>
                  )}
                  <Button 
                    onClick={handleLogout}
                    variant="destructive"
                    className="rounded-full shadow-sm font-outfit"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Sign Out
                  </Button>
                </div>
              </div>

              <Recap2026Entry compact />

              {/* Achievements Showcase */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.2 }}
              >
                <Card className="bg-card border-border shadow-xl">
                  <CardHeader>
                    <CardTitle className="text-xl font-outfit font-extrabold italic tracking-tight text-foreground flex items-center gap-2">
                      <Trophy className="w-6 h-6 text-primary" />
                      Achievement <span className="text-primary">Gallery</span>
                    </CardTitle>
                    <CardDescription className="text-muted-foreground font-outfit">
                      Showcase of your earned and purchased badges from the Store.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {!userData.inventory || userData.inventory.length === 0 ? (
                      <div className="text-center py-8 border-2 border-dashed border-border rounded-xl">
                        <ShoppingBag className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
                        <p className="text-muted-foreground mb-4">You haven't collected any badges yet.</p>
                        <Button asChild variant="outline" className="rounded-full">
                          <Link href="/store">Visit the Store</Link>
                        </Button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                        {userData.inventory.map((itemId: string, index: number) => {
                          const info = getInventoryItemMeta(itemId)
                          const Icon = info.icon

                          return (
                            <motion.div 
                              key={itemId} 
                              initial={{ opacity: 0, scale: 0.5 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ delay: 0.3 + (index * 0.1) }}
                              className="flex flex-col items-center p-4 rounded-2xl bg-muted/30 border border-border group transition-all hover:bg-muted/50 hover:scale-105 active:scale-95"
                            >
                              <div className={`p-3 rounded-full ${info.color} mb-3 shadow-inner`}>
                                <Icon className="w-8 h-8" />
                              </div>
                              <span className="text-xs font-bold text-center group-hover:text-primary transition-colors">{info.name}</span>
                            </motion.div>
                          )
                        })}
                        <Link href="/store" className="flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-dashed border-border hover:bg-muted/30 transition-all group">
                           <div className="p-3 rounded-full bg-muted mb-3 group-hover:scale-110 transition-transform">
                              <ShoppingBag className="w-8 h-8 text-muted-foreground" />
                           </div>
                           <span className="text-xs font-bold text-muted-foreground">More...</span>
                        </Link>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>

              {/* Profile Edit Action Card */}
              <Card className="bg-card border-border shadow-xl h-full overflow-hidden">
                <CardHeader className="text-center pb-6">
                  <CardTitle className="text-2xl font-outfit font-extrabold italic tracking-tight text-foreground">
                    Identity <span className="text-primary">Attributes</span>
                  </CardTitle>
                  <CardDescription className="text-muted-foreground font-outfit">User credentials and attributes</CardDescription>
                  {validationErrors.general && (
                    <div className="mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20">
                      <p className="text-red-500 text-sm text-center font-outfit">{validationErrors.general}</p>
                    </div>
                  )}
                </CardHeader>

                <CardContent className="space-y-6">
                  <div className="flex flex-col lg:flex-row items-center gap-6 lg:gap-8">
                    {/* Left Column: Cards Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 w-full">
                      <div className="flex items-center gap-3.5 p-4 rounded-xl bg-muted/40 border border-border/80 transition-all hover:bg-muted/70">
                        <div className="p-3 rounded-xl bg-primary/10 text-primary shrink-0">
                          <Mail className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-outfit font-semibold">Access Endpoint</p>
                          <p className="text-foreground font-medium font-outfit truncate text-sm">{userData.email || 'Not provided'}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-3.5 p-4 rounded-xl bg-muted/40 border border-border/80 transition-all hover:bg-muted/70">
                        <div className="p-3 rounded-xl bg-primary/10 text-primary shrink-0">
                          <Phone className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-outfit font-semibold">Secure Comms</p>
                          <p className="text-foreground font-medium font-outfit truncate text-sm">{userData.phone_number || 'Not provided'}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-3.5 p-4 rounded-xl bg-muted/40 border border-border/80 transition-all hover:bg-muted/70">
                        <div className="p-3 rounded-xl bg-primary/10 text-primary shrink-0">
                          <User className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <Label htmlFor="username" className="text-[10px] uppercase tracking-wider text-muted-foreground block mb-1 font-outfit font-semibold">Designation</Label>
                          {isEditing ? (
                            <>
                              <Input
                                id="username"
                                name="username"
                                value={editForm.username}
                                onChange={handleInputChange}
                                className={`bg-background border-2 border-border text-foreground focus:border-primary focus:ring-primary/20 font-outfit h-9 text-sm ${validationErrors.username ? 'border-red-500' : ''}`}
                              />
                              {validationErrors.username && (
                                <p className="text-red-500 text-xs mt-1 font-outfit">{validationErrors.username}</p>
                              )}
                            </>
                          ) : (
                            <p className="text-foreground font-medium font-outfit truncate text-sm">{userData.username}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3.5 p-4 rounded-xl bg-muted/40 border border-border/80 transition-all hover:bg-muted/70">
                        <div className="p-3 rounded-xl bg-primary/10 text-primary shrink-0">
                          <Calendar className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <Label htmlFor="age" className="text-[10px] uppercase tracking-wider text-muted-foreground block mb-1 font-outfit font-semibold">Cycle Count</Label>
                          {isEditing ? (
                            <>
                              <Input
                                id="age"
                                name="age"
                                type="number"
                                value={editForm.age}
                                onChange={handleInputChange}
                                className={`bg-background border-2 border-border text-foreground focus:border-primary focus:ring-primary/20 font-outfit h-9 text-sm ${validationErrors.age ? 'border-red-500' : ''}`}
                              />
                              {validationErrors.age && (
                                <p className="text-red-500 text-xs mt-1 font-outfit">{validationErrors.age}</p>
                              )}
                            </>
                          ) : (
                            <p className="text-foreground font-medium font-outfit truncate text-sm">{userData.age}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3.5 p-4 rounded-xl bg-muted/40 border border-border/80 transition-all hover:bg-muted/70">
                        <div className="p-3 rounded-xl bg-primary/10 text-primary shrink-0">
                          <BookOpen className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-outfit font-semibold">Core Class</p>
                          <p className="text-foreground font-medium font-outfit truncate text-sm">{userData.specialization}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3.5 p-4 rounded-xl bg-muted/40 border border-border/80 transition-all hover:bg-muted/70">
                        <div className={`p-3 rounded-xl shrink-0 ${userData.status === 'graduated' || userData.current_level === null ? 'bg-amber-500/10 text-amber-500' : 'bg-primary/10 text-primary'}`}>
                          <GraduationCap className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-outfit font-semibold">
                            {userData.status === 'graduated' || userData.current_level === null ? 'Academic Standing' : 'Authority Level'}
                          </p>
                          <p className="text-foreground font-medium font-outfit truncate text-sm">
                            {userData.status === 'graduated' || userData.current_level === null
                              ? 'Alumni (Graduated)'
                              : `Level ${userData.current_level || 1}`}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Chameleon Reading Mascot */}
                    <div className="w-full lg:w-[360px] flex items-center justify-center shrink-0 p-2">
                      <div className="relative w-64 h-64 sm:w-80 sm:h-80 lg:w-[360px] lg:h-[360px]">
                        <Image
                          src="/images/chameleon/04_chameleon_reading.png"
                          alt="Chameleon Reading"
                          fill
                          className="object-contain drop-shadow-xl"
                          priority
                        />
                      </div>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="flex justify-end gap-2 font-outfit pt-4 border-t border-border mt-6">
                      <Button 
                        onClick={handleCancelEdit}
                        variant="outline"
                        className="rounded-full transition-all px-8 cursor-pointer"
                      >
                        <X className="w-4 h-4 mr-2" /> Abort
                      </Button>
                      <Button 
                        onClick={handleSaveEdit}
                        disabled={isSaving}
                        className="rounded-full bg-primary min-w-[120px] text-primary-foreground font-bold shadow-md transition-all cursor-pointer"
                      >
                        {isSaving ? <LoadingSpinner size="sm" className="mr-2" /> : <Save className="w-4 h-4 mr-2" />} Sync
                      </Button>
                    </div>
                  ) : (
                    <div className="flex justify-end pt-4 border-t border-border mt-6">
                      <Button 
                        onClick={handleEdit}
                        variant="secondary"
                        className="rounded-full min-w-[200px] font-outfit font-bold transition-all cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4 mr-2" /> Modify Attributes
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
              </motion.div>
            </TabsContent>


            {/* TAB 2: Academic Tracking */}
            <TabsContent value="academic" className="space-y-6 outline-none">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4 }}
                className="space-y-6"
              >

              {/* Progress Visualization */}
              <ProgressDotPlot quizData={quizData} />

              {/* Registered Subjects */}
              <Card className="bg-card border-border shadow-xl">
                <CardHeader className="pb-6 border-b border-border/40">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <CardTitle className="text-2xl font-outfit font-extrabold italic tracking-tight text-foreground flex items-center gap-3">
                        <BookOpen className="w-6 h-6 text-primary" />
                        Dynamic Course <span className="text-primary">Registrations</span>
                      </CardTitle>
                      <CardDescription className="text-muted-foreground font-outfit">
                        Select and arrange subjects from your department ({userData.specialization})
                      </CardDescription>
                    </div>
                    
                    <Button 
                      onClick={() => {
                        setTempSelectedCourses(registrations.courses || [])
                        setSearchQuery("")
                        setIsRegisterDialogOpen(true)
                      }}
                      className="rounded-full font-bold shadow-md bg-primary hover:bg-primary/95 transition-all text-xs self-start sm:self-center"
                      size="sm"
                    >
                      <Plus className="w-4 h-4 mr-1.5" /> Modify Selections
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="pt-6">
                  {subjectsLoading ? (
                    <div className="flex justify-center py-12"><LoadingSpinner /></div>
                  ) : userSubjects.length === 0 ? (
                    <div className="text-center py-16 text-muted-foreground font-outfit bg-muted/10 rounded-2xl border-2 border-dashed border-border/60 p-6 flex flex-col items-center justify-center">
                      <BookOpen className="w-16 h-16 mb-4 text-primary animate-pulse" />
                      <h3 className="text-lg font-bold text-foreground mb-1">No Registered Subjects</h3>
                      <p className="text-sm text-muted-foreground max-w-sm mb-6 text-center">
                        You haven't registered any subjects for this term yet. Customize your learning path by selecting courses from your department.
                      </p>
                      <Button
                        onClick={() => {
                          setTempSelectedCourses(registrations.courses || [])
                          setSearchQuery("")
                          setIsRegisterDialogOpen(true)
                        }}
                        className="rounded-full font-bold px-6"
                      >
                        <Plus className="w-4 h-4 mr-2" /> Register Now
                      </Button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <AnimatePresence mode="popLayout">
                        {userSubjects.map((subject: any, index: number) => (
                          <motion.div 
                            key={subject.id}
                            layout
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.9 }}
                            transition={{ type: "spring", stiffness: 300, damping: 25 }}
                            className="p-6 rounded-2xl bg-muted/30 border border-border hover:border-primary/40 hover:shadow-md transition-all duration-300 group relative overflow-hidden"
                          >
                            <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full -mr-12 -mt-12 transition-all group-hover:bg-primary/10" />
                            
                            {/* Subject Header */}
                            <div className="mb-4 relative z-10 border-b border-border pb-3">
                              <div className="flex justify-between items-start gap-2 mb-2">
                                <h3 className="text-foreground font-outfit font-bold text-lg group-hover:text-primary transition-colors line-clamp-1 flex-1">
                                  <Link 
                                    href={
                                      subject.category === 'faculty' 
                                        ? `/specialization/${userDepartmentKey}/faculty-electives/${subject.id}` 
                                        : subject.category === 'program' 
                                        ? `/specialization/${userDepartmentKey}/program-electives/${subject.id}` 
                                        : `/specialization/${userDepartmentKey}/${subject.level}/${subject.id}`
                                    } 
                                    className="hover:underline"
                                  >
                                    {subject.name}
                                  </Link>
                                </h3>
                                {/* Reordering & Removal Controls */}
                                <div className="flex items-center gap-1 shrink-0 bg-background/80 backdrop-blur-sm p-1 rounded-full border border-border/50 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => handleMoveSubject(index, 'up')}
                                    disabled={index === 0 || isSaving}
                                    className="h-6 w-6 rounded-full hover:bg-primary/10 hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent"
                                    title="Move Left/Up"
                                  >
                                    <ChevronUp className="h-3.5 w-3.5 -rotate-90" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => handleMoveSubject(index, 'down')}
                                    disabled={index === userSubjects.length - 1 || isSaving}
                                    className="h-6 w-6 rounded-full hover:bg-primary/10 hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent"
                                    title="Move Right/Down"
                                  >
                                    <ChevronDown className="h-3.5 w-3.5 -rotate-90" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    onClick={() => handleRemoveSubject(subject.id)}
                                    disabled={isSaving}
                                    className="h-6 w-6 rounded-full hover:bg-red-500/10 hover:text-red-500 text-muted-foreground"
                                    title="Remove Subject"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                              <div className="flex items-center justify-between">
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-outfit">{subject.code}</p>
                                <div className="flex gap-2">
                                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-outfit font-bold">
                                    {subject.creditHours} CR
                                  </span>
                                  <span className="text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-outfit font-bold border border-border/50">
                                    {subject.category === 'faculty'
                                      ? 'Faculty Elective'
                                      : subject.category === 'program'
                                      ? 'Program Elective'
                                      : `Lvl ${subject.level} • ${subject.term === 'term1' ? 'T1' : 'T2'}`}
                                  </span>
                                </div>
                              </div>
                            </div>
                            
                            {/* Subject Description */}
                            <p className="text-sm text-muted-foreground mb-6 line-clamp-2 min-h-[40px] font-outfit">
                              {subject.description}
                            </p>
                            
                            {/* Material Links */}
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 relative z-10">
                              <Button asChild size="sm" variant="outline" className="h-9 rounded-md border text-primary font-outfit font-bold text-[11px] transition-all hover:bg-primary/10">
                                <Link 
                                  href={
                                    subject.category === 'faculty' 
                                      ? `/specialization/${userDepartmentKey}/faculty-electives/${subject.id}` 
                                      : subject.category === 'program' 
                                      ? `/specialization/${userDepartmentKey}/program-electives/${subject.id}` 
                                      : `/specialization/${userDepartmentKey}/${subject.level}/${subject.id}`
                                  }
                                >
                                  <GraduationCap className="w-3 h-3 mr-1" /> COURSE
                                </Link>
                              </Button>
                              {subject.materials.lectures && (Array.isArray(subject.materials.lectures) ? subject.materials.lectures.length > 0 : subject.materials.lectures.trim() !== '') && (
                                <Button asChild size="sm" variant="default" className="h-9 rounded-md font-outfit font-bold text-[11px] transition-all">
                                  <Link href={createDriveLink(subject.materials.lectures, subject.name)}><BookOpen className="w-3 h-3 mr-1" /> LECTURES</Link>
                                </Button>
                              )}
                              {subject.materials.sections && (Array.isArray(subject.materials.sections) ? (subject.materials.sections as any).length > 0 : subject.materials.sections.trim() !== '') && (
                                <Button asChild size="sm" variant="outline" className="h-9 rounded-md border text-primary font-outfit font-bold text-[11px] transition-all hover:bg-primary/10">
                                  <Link href={createDriveLink(subject.materials.sections, subject.name)}><FileText className="w-3 h-3 mr-1" /> SECTIONS</Link>
                                </Button>
                              )}
                              {(subjectsWithDbQuizzes.has(subject.id) || (subject.materials?.quizzes && subject.materials.quizzes.length > 0)) && (
                                <Button asChild size="sm" variant="outline" className="h-9 rounded-md border text-primary font-outfit font-bold text-[11px] transition-all hover:bg-primary/10">
                                  <Link 
                                    href={
                                      subject.category === 'faculty' 
                                        ? `/specialization/${userDepartmentKey}/faculty-electives/${subject.id}?tab=quizzes` 
                                        : subject.category === 'program' 
                                        ? `/specialization/${userDepartmentKey}/program-electives/${subject.id}?tab=quizzes` 
                                        : `/specialization/${userDepartmentKey}/${subject.level}/${subject.id}?tab=quizzes`
                                    }
                                  >
                                    <Trophy className="w-3 h-3 mr-1" /> QUIZZES
                                  </Link>
                                </Button>
                              )}
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Dynamic Course Registration Dialog */}
              <Dialog open={isRegisterDialogOpen} onOpenChange={setIsRegisterDialogOpen}>
                <DialogContent className="max-w-2xl bg-card border-border shadow-2xl p-6 overflow-hidden" data-lenis-prevent>
                  {(() => {
                    return (
                      <>
                        <DialogHeader>
                          <DialogTitle className="text-2xl font-outfit font-extrabold italic tracking-tight text-foreground flex items-center gap-2">
                            <BookOpen className="w-6 h-6 text-primary" />
                            Select <span className="text-primary">Department Subjects</span>
                          </DialogTitle>
                          <DialogDescription className="text-muted-foreground font-outfit">
                            Select courses from {userData.specialization} (including core courses, program electives, and faculty electives). You can select up to 8 courses in total.
                          </DialogDescription>
                        </DialogHeader>
 
                        <div className="space-y-4 my-4">
                          {/* Search input */}
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground size-4" />
                            <Input
                              placeholder="Search subjects by name or code..."
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              className="pl-9 bg-background border-border animate-none"
                            />
                          </div>
 
                          {/* Subject list */}
                          <div className="max-h-[350px] overflow-y-auto pr-1 space-y-4 custom-scrollbar" data-lenis-prevent>
                            {(() => {
                              const filtered = allDepartmentSubjects.filter(sub => 
                                sub.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                                sub.code.toLowerCase().includes(searchQuery.toLowerCase())
                              );
 
                              if (filtered.length === 0) {
                                return (
                                  <div className="text-center py-8 text-muted-foreground font-outfit bg-muted/20 rounded-lg">
                                    No subjects found matching your search.
                                  </div>
                                );
                              }
 
                              // Group by category, level, and term
                              const groups: { [key: string]: any[] } = {};
                              filtered.forEach(sub => {
                                let groupKey = '';
                                if (sub.category === 'faculty') {
                                  groupKey = '🏛️ Faculty Electives';
                                } else if (sub.category === 'program') {
                                  groupKey = '🎯 Program Electives';
                                } else {
                                  groupKey = `📚 Level ${sub.level} - ${sub.term === 'term1' ? 'Term 1' : 'Term 2'}`;
                                }
                                if (!groups[groupKey]) groups[groupKey] = [];
                                groups[groupKey].push(sub);
                              });
 
                              return Object.entries(groups).map(([groupTitle, subs]) => (
                                <div key={groupTitle} className="space-y-2">
                                  <h4 className="text-xs font-bold uppercase tracking-wider text-primary border-b border-border/50 pb-1">
                                    {groupTitle}
                                  </h4>
                                  <div className="grid grid-cols-1 gap-2">
                                    {subs.map(sub => {
                                      const isChecked = tempSelectedCourses.includes(sub.id);
                                      const limitReached = tempSelectedCourses.length >= 8;
                                      const isDisable = !isChecked && limitReached;
 
                                      return (
                                        <div 
                                          key={sub.id} 
                                          onClick={() => {
                                            if (isDisable) {
                                              addToast("You can select up to 8 courses in total!", "error");
                                              return;
                                            }
                                            setTempSelectedCourses(prev => 
                                              prev.includes(sub.id) 
                                                ? prev.filter(id => id !== sub.id) 
                                                : [...prev, sub.id]
                                            );
                                          }}
                                          className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                                            isChecked 
                                              ? 'border-primary/50 bg-primary/5' 
                                              : isDisable 
                                                ? 'border-border/20 bg-muted/5 opacity-50 cursor-not-allowed' 
                                                : 'border-border/50 bg-muted/10 hover:bg-muted/45'
                                          }`}
                                        >
                                          <Checkbox 
                                            id={`sub-${sub.id}`} 
                                            checked={isChecked}
                                            disabled={isDisable}
                                            onCheckedChange={() => {}} // handled by div click
                                            className="mt-1 shrink-0"
                                          />
                                          <div className="space-y-0.5 flex-1">
                                            <div className="flex items-center justify-between gap-2 w-full">
                                              <div className="flex items-center gap-2">
                                                <span className={`font-bold text-sm ${isDisable ? 'text-muted-foreground' : 'text-foreground'}`}>
                                                  {sub.name}
                                                </span>
                                                <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded font-mono">
                                                  {sub.code}
                                                </span>
                                              </div>
                                              <a 
                                                href={
                                                  sub.category === 'faculty' 
                                                    ? `/specialization/${userDepartmentKey}/faculty-electives/${sub.id}` 
                                                    : sub.category === 'program' 
                                                    ? `/specialization/${userDepartmentKey}/program-electives/${sub.id}` 
                                                    : `/specialization/${userDepartmentKey}/${sub.level}/${sub.id}`
                                                }
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                onClick={(e) => e.stopPropagation()}
                                                className="text-[11px] text-primary hover:underline font-bold font-outfit inline-flex items-center gap-1 hover:text-primary/80 shrink-0 ml-auto"
                                                title="Open course page in new tab"
                                              >
                                                Course Page <GraduationCap className="size-3.5" />
                                              </a>
                                            </div>
                                            <p className="text-xs text-muted-foreground line-clamp-1">{sub.description}</p>
                                            <div className="flex items-center gap-2">
                                              <span className="text-[9px] uppercase tracking-wider font-bold bg-primary/10 text-primary px-1.5 py-0.5 rounded-full inline-block">
                                                {sub.creditHours} Credits
                                              </span>
                                              {isDisable && (
                                                <span className="text-[9px] text-red-500 font-bold">
                                                  Limit of 8 reached
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ));
                            })()}
                          </div>
                        </div>
 
                        <DialogFooter className="flex items-center justify-between border-t border-border pt-4 mt-4">
                          <div className="text-xs text-muted-foreground font-outfit flex gap-4">
                            <span>Total selected: <span className={`font-bold ${tempSelectedCourses.length === 8 ? 'text-primary' : 'text-foreground'}`}>{tempSelectedCourses.length}/8</span></span>
                          </div>
                          <div className="flex gap-2">
                            <Button 
                              variant="outline" 
                              onClick={() => setIsRegisterDialogOpen(false)}
                              className="rounded-full px-5"
                            >
                              Cancel
                            </Button>
                            <Button 
                              onClick={() => handleSaveRegistrations(tempSelectedCourses)}
                              disabled={isSaving}
                              className="rounded-full px-6"
                            >
                              {isSaving ? <LoadingSpinner size="sm" className="mr-2" /> : <Save className="w-4 h-4 mr-2" />} Save Selections
                            </Button>
                          </div>
                        </DialogFooter>
                      </>
                    );
                  })()}
                </DialogContent>
              </Dialog>

              {/* Quiz Database Logs */}
              <Card className="bg-card border-border shadow-xl h-full mt-8">
                <CardHeader className="text-center pb-6">
                  <CardTitle className="text-2xl font-outfit font-extrabold italic tracking-tight text-foreground">
                    Network <span className="text-primary">Activity Logs</span>
                  </CardTitle>
                  <CardDescription className="text-muted-foreground font-outfit">
                    Recent synchronization logs and performance metrics
                  </CardDescription>
                </CardHeader>
                <CardContent className="overflow-y-auto custom-scrollbar" style={{maxHeight: '30rem'}}>
                  {paginatedData.length > 0 ? (
                    <div className="space-y-4">
                      {paginatedData.map((attempt, index) => {
                        const themeColor = 'hsl(var(--primary))'; 
                        
                        return (
                          <div
                            key={attempt.id || index}
                            className="p-4 rounded-lg border border-border relative overflow-hidden bg-muted/30"
                          >
                            <div className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: themeColor }} />
                            <div className="relative z-10 flex flex-col md:flex-row justify-between md:items-center pl-2">
                              <div>
                                <h3 className="text-foreground font-outfit font-bold">Quiz #{attempt.quiz_id}</h3>
                                <div className="text-sm text-foreground/80 font-outfit font-medium">Score: <span className="text-primary">{Math.round(attempt.score || 0)}%</span></div>
                              </div>
                              <div className="text-xs text-muted-foreground font-outfit mt-2 md:mt-0 flex items-center bg-background px-2 py-1 rounded-md border border-border">
                                <Calendar className="w-3 h-3 inline mr-2 text-muted-foreground"/>
                                {new Date(attempt.created_at || attempt.solved_at).toLocaleDateString()}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {hasMore && (
                        <Button variant="secondary" onClick={loadMoreQuizzes} disabled={loadingMore} className="w-full mt-4">
                          {loadingMore ? <LoadingSpinner size="sm"/> : 'Load Older Logs'}
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="text-center py-12 text-muted-foreground font-outfit bg-muted/20 border border-dashed rounded-lg">
                      <BookOpen className="w-10 h-10 text-muted-foreground mx-auto mb-4 opacity-50" />
                      <p>No activity logs found</p>
                    </div>
                  )}
                </CardContent>
              </Card>
              </motion.div>
            </TabsContent>

            <TabsContent value="appearance" className="space-y-6 outline-none">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
              >
                <Card className="bg-card border-border shadow-xl mb-6">
                  <CardHeader>
                    <CardTitle className="font-outfit font-bold italic flex items-center gap-2">
                      <Calendar className="size-5 text-primary"/> Time & Temporal Settings
                    </CardTitle>
                    <CardDescription className="font-outfit text-muted-foreground">Configure how time is displayed across your node interface</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-0 p-0 bg-muted/20 border-t border-border/50 divide-y divide-border/50">
                    {/* Time Format Toggle */}
                    <div className="flex items-center justify-between p-6">
                      <div className="space-y-1">
                        <p className="font-bold font-outfit text-foreground">Clock Format</p>
                        <p className="text-xs text-muted-foreground font-outfit">Toggle between 12-hour and 24-hour global indexing</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold ${timeFormat === '12h' ? 'text-primary' : 'text-muted-foreground'}`}>12H</span>
                        <Button 
                          onClick={toggleTimeFormat}
                          variant="outline" 
                          size="sm" 
                          className="w-16 h-8 rounded-full border-2 p-0 relative overflow-hidden group border-primary/30"
                        >
                           <motion.div 
                            animate={{ x: timeFormat === '12h' ? -16 : 16 }}
                            className="w-6 h-6 rounded-full bg-primary shadow-lg shadow-primary/40 relative z-10"
                           />
                        </Button>
                        <span className={`text-xs font-bold ${timeFormat === '24h' ? 'text-primary' : 'text-muted-foreground'}`}>24H</span>
                      </div>
                    </div>

                    {/* Show Seconds Toggle */}
                    <div className="flex items-center justify-between p-6">
                      <div className="space-y-1">
                        <p className="font-bold font-outfit text-foreground">Show Seconds</p>
                        <p className="text-xs text-muted-foreground font-outfit">Display real-time seconds in the clock</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold ${!showSeconds ? 'text-primary' : 'text-muted-foreground'}`}>OFF</span>
                        <Button 
                          onClick={toggleShowSeconds}
                          variant="outline" 
                          size="sm" 
                          className="w-16 h-8 rounded-full border-2 p-0 relative overflow-hidden group border-primary/30"
                        >
                           <motion.div 
                            animate={{ x: !showSeconds ? -16 : 16 }}
                            className="w-6 h-6 rounded-full bg-primary shadow-lg shadow-primary/40 relative z-10"
                           />
                        </Button>
                        <span className={`text-xs font-bold ${showSeconds ? 'text-primary' : 'text-muted-foreground'}`}>ON</span>
                      </div>
                    </div>

                    {/* Show Date Toggle */}
                    <div className="flex items-center justify-between p-6">
                      <div className="space-y-1">
                        <p className="font-bold font-outfit text-foreground">Show Date & Day</p>
                        <p className="text-xs text-muted-foreground font-outfit">Display the current date and day of the week</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold ${!showDate ? 'text-primary' : 'text-muted-foreground'}`}>OFF</span>
                        <Button 
                          onClick={toggleShowDate}
                          variant="outline" 
                          size="sm" 
                          className="w-16 h-8 rounded-full border-2 p-0 relative overflow-hidden group border-primary/30"
                        >
                           <motion.div 
                            animate={{ x: !showDate ? -16 : 16 }}
                            className="w-6 h-6 rounded-full bg-primary shadow-lg shadow-primary/40 relative z-10"
                           />
                        </Button>
                        <span className={`text-xs font-bold ${showDate ? 'text-primary' : 'text-muted-foreground'}`}>ON</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                 <ColorThemeSelector inventory={userData?.inventory || []} />
                <ThemeModeSelector />
                <Card className="bg-card border-border shadow-xl mt-6">
                  <CardHeader>
                    <CardTitle className="font-outfit font-bold italic flex items-center gap-2">
                      <Shield className="size-5 text-primary" /> Privacy &amp; Analytics
                    </CardTitle>
                    <CardDescription className="font-outfit text-muted-foreground">
                      Choose whether anonymous usage analytics may run on this device
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-0 bg-muted/20 border-t border-border/50">
                    <AnalyticsPrivacyControl />
                  </CardContent>
                </Card>
              </motion.div>
            </TabsContent>


            {/* TAB 4: Visual Effects */}
            <TabsContent value="visuals" className="space-y-6 outline-none">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5 }}
              >
                <VisualEffectsSettings 
                  inventory={userData?.inventory || []} 
                  userAvatar={userData?.profile_image}
                  username={userData?.username || userData?.full_name || 'You'}
                />
              </motion.div>
            </TabsContent>

            {/* TAB: Reports & Complaints */}
            <TabsContent value="reports" className="space-y-6 outline-none">
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="space-y-6 font-rubik"
                dir="ltr"
              >
                {/* Reports Header & Actions Card */}
                <Card className="bg-card border-border shadow-xl overflow-hidden relative">
                  <div className="absolute top-0 right-0 w-80 h-80 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
                  <CardHeader className="pb-4 border-b border-border/50">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-primary/20 border border-primary/30 flex items-center justify-center text-primary shadow-sm shrink-0">
                          <LifeBuoy className="w-6 h-6 animate-pulse" />
                        </div>
                        <div>
                          <CardTitle className="text-xl md:text-2xl font-bold font-rubik text-foreground flex items-center gap-2">
                            <span>Reports &amp; Feedback Center</span>
                            <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
                              Support Portal
                            </Badge>
                          </CardTitle>
                          <CardDescription className="text-muted-foreground text-xs md:text-sm mt-0.5 font-rubik">
                            Track the status of your submitted reports and check official responses from the admin team.
                          </CardDescription>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => refreshUserReports(userData?.auth_id)}
                          disabled={loadingReports}
                          className="rounded-full text-xs font-bold border-border"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingReports ? "animate-spin" : ""}`} />
                          Refresh
                        </Button>

                        <Button
                          asChild
                          className="rounded-full text-xs font-bold bg-gradient-to-r from-primary to-secondary text-primary-foreground shadow-md hover:brightness-105 active:scale-95 transition-all"
                        >
                          <Link href="/report">
                            <Plus className="w-4 h-4 mr-1.5" />
                            Submit New Report
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-6">
                    {/* Stats counters */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                      <div className="p-4 rounded-xl bg-muted/40 border border-border/50 text-center">
                        <div className="text-xs text-muted-foreground font-medium mb-1">Total Reports</div>
                        <div className="text-2xl font-extrabold text-foreground">{userReports.length}</div>
                      </div>
                      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-center">
                        <div className="text-xs text-amber-500 font-medium mb-1">Under Review (Open)</div>
                        <div className="text-2xl font-extrabold text-amber-500">
                          {userReports.filter(r => r.status === 'open').length}
                        </div>
                      </div>
                      <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 text-center">
                        <div className="text-xs text-blue-500 font-medium mb-1">In Progress</div>
                        <div className="text-2xl font-extrabold text-blue-500">
                          {userReports.filter(r => r.status === 'in_progress').length}
                        </div>
                      </div>
                      <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center">
                        <div className="text-xs text-emerald-500 font-medium mb-1">Resolved</div>
                        <div className="text-2xl font-extrabold text-emerald-500">
                          {userReports.filter(r => r.status === 'resolved').length}
                        </div>
                      </div>
                    </div>

                    {/* Reports List */}
                    {loadingReports ? (
                      <div className="py-16 flex flex-col items-center justify-center text-center text-muted-foreground space-y-3">
                        <Loader2 className="w-8 h-8 animate-spin text-primary" />
                        <p className="text-sm font-medium">Fetching your reports...</p>
                      </div>
                    ) : userReports.length === 0 ? (
                      <div className="py-14 text-center border border-dashed border-border rounded-2xl p-8 space-y-3">
                        <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mx-auto">
                          <LifeBuoy className="w-7 h-7" />
                        </div>
                        <h4 className="text-base font-bold text-foreground">No reports recorded on your account</h4>
                        <p className="text-xs text-muted-foreground max-w-md mx-auto">
                          If you encounter any bug, course content issue, or have a suggestion, we&apos;re here to help!
                        </p>
                        <div className="pt-2">
                          <Button
                            asChild
                            className="rounded-full text-xs font-bold bg-primary text-primary-foreground shadow-md hover:brightness-105 active:scale-95 transition-all"
                          >
                            <Link href="/report">
                              <Plus className="w-4 h-4 mr-1.5" />
                              Submit Your First Report
                            </Link>
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {userReports.map((report) => {
                          const getCategoryBadge = () => {
                            switch (report.category) {
                              case "bug":
                                return <Badge variant="outline" className="border-red-500/30 text-red-500 bg-red-500/10 gap-1 text-[11px]"><Bug className="w-3 h-3" /> Technical Bug</Badge>
                              case "content":
                                return <Badge variant="outline" className="border-blue-500/30 text-blue-500 bg-blue-500/10 gap-1 text-[11px]"><BookOpen className="w-3 h-3" /> Course Content</Badge>
                              case "account":
                                return <Badge variant="outline" className="border-amber-500/30 text-amber-500 bg-amber-500/10 gap-1 text-[11px]"><User className="w-3 h-3" /> Account Issue</Badge>
                              case "feature_request":
                                return <Badge variant="outline" className="border-purple-500/30 text-purple-500 bg-purple-500/10 gap-1 text-[11px]"><Sparkles className="w-3 h-3" /> Feature Request</Badge>
                              default:
                                return <Badge variant="outline" className="border-emerald-500/30 text-emerald-500 bg-emerald-500/10 gap-1 text-[11px]"><MessageSquareWarning className="w-3 h-3" /> General</Badge>
                            }
                          }

                          const getStatusPill = () => {
                            switch (report.status) {
                              case "open":
                                return (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30 shadow-sm shadow-amber-500/10">
                                    <Clock className="w-3.5 h-3.5" />
                                    Under Review (Open)
                                  </span>
                                )
                              case "in_progress":
                                return (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-500/15 text-blue-500 border border-blue-500/30 shadow-sm shadow-blue-500/10">
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    In Progress
                                  </span>
                                )
                              case "resolved":
                                return (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 shadow-sm shadow-emerald-500/10">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Resolved
                                  </span>
                                )
                              case "closed":
                                return (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-muted text-muted-foreground border border-border">
                                    Closed
                                  </span>
                                )
                              default:
                                return null
                            }
                          }

                          return (
                            <Card
                              key={report.id}
                              className="bg-card/70 border-border shadow-sm hover:border-primary/40 transition-all rounded-2xl overflow-hidden"
                            >
                              <CardHeader className="p-5 pb-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    {getCategoryBadge()}
                                    <span className="text-xs text-muted-foreground font-medium">
                                      Priority:{" "}
                                      <strong className={report.priority === "urgent" ? "text-red-500 capitalize" : "text-foreground capitalize"}>
                                        {report.priority}
                                      </strong>
                                    </span>
                                    <span className="text-muted-foreground text-xs">•</span>
                                    <span className="text-xs text-muted-foreground">
                                      {new Date(report.created_at).toLocaleDateString("en-US", {
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric"
                                      })}
                                    </span>
                                  </div>

                                  <div>{getStatusPill()}</div>
                                </div>

                                <CardTitle className="text-base font-bold mt-2 text-foreground">
                                  {report.title}
                                </CardTitle>
                              </CardHeader>

                              <CardContent className="px-5 py-2 space-y-3">
                                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
                                  {report.description}
                                </p>

                                {/* Admin response block */}
                                {report.admin_reply && (
                                  <div className="p-4 rounded-xl bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border border-primary/20 space-y-2 mt-3 shadow-inner">
                                    <div className="flex items-center justify-between text-xs font-bold text-primary">
                                      <span className="flex items-center gap-1.5">
                                        <ShieldCheck className="w-4 h-4 text-primary" />
                                        Admin Response ({report.admin_name || "Support Team"}):
                                      </span>
                                      {report.resolved_at && (
                                        <span className="text-[11px] text-muted-foreground font-normal">
                                          {new Date(report.resolved_at).toLocaleDateString("en-US")}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs sm:text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                                      {report.admin_reply}
                                    </p>
                                  </div>
                                )}
                              </CardContent>

                              <CardFooter className="px-5 py-2.5 bg-muted/20 border-t border-border/40 text-[11px] text-muted-foreground flex items-center justify-between">
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  ID: {report.id.slice(0, 8)}...
                                </span>
                                {report.page_url && (
                                  <span className="font-mono text-xs text-primary underline">
                                    {report.page_url}
                                  </span>
                                )}
                              </CardFooter>
                            </Card>
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Report submission modal */}
                <ReportModal
                  open={isReportModalOpen}
                  onOpenChange={setIsReportModalOpen}
                  onReportSubmitted={() => refreshUserReports(userData?.auth_id)}
                />
              </motion.div>
            </TabsContent>

            {/* TAB 5: Security (Danger Zone) */}
            <TabsContent value="professional" className="space-y-6 outline-none">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5 }}
              >
                {userData.deletion_scheduled_at && (
                <div className="p-4 rounded-xl bg-red-500/10 border-2 border-red-500 shadow-sm mb-6">
                  <h3 className="text-red-500 font-bold mb-2 font-outfit flex items-center gap-2"><Shield className="w-4 h-4"/> DELETION SCHEDULED</h3>
                  <p className="font-outfit text-sm text-foreground">Your account is queued for termination on: <span className="font-bold">{new Date(userData.deletion_scheduled_at).toLocaleDateString()}</span>. Proceed with cancellation below if this was a mistake.</p>
                </div>
              )}



              <Card className="bg-background border-red-500/30 shadow-lg shadow-red-500/5">
                <CardHeader className="pb-6 border-b border-border/50">
                  <CardTitle className="text-xl font-outfit font-extrabold tracking-tight text-red-500 flex items-center gap-2">
                    <Shield className="w-5 h-5"/> Protocol Termination
                  </CardTitle>
                  <CardDescription className="text-muted-foreground font-outfit uppercase text-[10px] tracking-[0.1em]">
                    Secure identity deletion node
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-6">
                  <div className="p-4 rounded-xl bg-red-500/5 border border-red-500/20 font-outfit">
                    <p className="text-foreground text-sm mb-4">
                      ⚠️ <span className="italic font-bold text-red-500">SOMETIMES WE NEED TO INITIALIZE A SYSTEM WIPE</span> 
                    </p>
                    <p className="text-muted-foreground text-[11px] leading-relaxed">
                      Executing account termination will purge all synchronized attempt data, encrypted notifications, and identity footprints. 
                      A 14-day protocol window allows for manual restoration if necessary.
                    </p>
                  </div>
                  
                  <div className="flex justify-end">
                    <DeleteAccountDialog
                      userId={userData.user_id}
                      username={userData.username}
                      quizCount={quizData.length}
                      deletionScheduledAt={userData.deletion_scheduled_at}
                      onDeletionScheduled={() => {
                        window.location.reload()
                      }}
                      onDeletionCancelled={() => {
                        window.location.reload()
                      }}
                    />
                  </div>
                </CardContent>
              </Card>
              </motion.div>
            </TabsContent>

          </Tabs>
        </div>
      </main>
    </div>
  )
}
