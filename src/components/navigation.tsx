// [PERF] Optimized: ALL framer-motion removed — replaced with CSS animations + transitions
// [PERF] backdrop-blur-xl → bg-background/90 on mobile for GPU savings
// components/navigation.tsx (updated)
"use client"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import Image from "next/image"
import { Moon, Sun, Menu, X, LogIn, UserPlus, BookMarked, BrainCircuit, SquareUserRound, LogOut, Home, HelpCircle, ChevronDown, ShoppingBag, BookOpen, GraduationCap } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { getStudentSession } from "@/lib/auth"
import { formatTAName } from "@/lib/ta-utils"
import { createBrowserClient } from "@/lib/supabase/client"
import { NotificationBell } from "./notification-bell"
import { useLenis } from "lenis/react"
// ThemeSwitcher and extra icons removed (not used here)
import { User } from "@/lib/types"
import { useTheme } from "@/components/theme-provider"
import AvatarBorder from "./visual-effects/avatar-border"
import { IDE_NAV_COLLAPSED_EVENT, IDE_NAV_COLLAPSED_KEY, readIdeNavCollapsed } from "@/lib/ide-nav-state"

const navItems = [
  { name: "Store", href: "/store", icon: ShoppingBag },
  { name: "Specializations", href: "#", icon: SquareUserRound },
  { name: "Study Spaces", href: "/study-spaces", icon: BookMarked  },
  { name: "Marline", href: "/marline", icon: BrainCircuit },
]

// Shared time ticker: single background interval across all NavClock instances, pauses when tab is hidden
let sharedTime: Date | null = null
let sharedTimer: NodeJS.Timeout | null = null
const timeSubscribers = new Set<(t: Date) => void>()

function subscribeNavClock(callback: (t: Date) => void) {
  timeSubscribers.add(callback)
  if (sharedTime) callback(sharedTime)

  if (!sharedTimer && typeof window !== "undefined") {
    const tick = () => {
      if (document.hidden) return
      sharedTime = new Date()
      timeSubscribers.forEach(cb => cb(sharedTime!))
    }
    tick()
    sharedTimer = setInterval(tick, 1000)

    const onVisibility = () => {
      if (!document.hidden) tick()
    }
    document.addEventListener("visibilitychange", onVisibility)
  }

  return () => {
    timeSubscribers.delete(callback)
    if (timeSubscribers.size === 0 && sharedTimer) {
      clearInterval(sharedTimer)
      sharedTimer = null
    }
  }
}

function NavClock() {
  const [time, setTime] = useState<Date | null>(sharedTime)
  const [format, setFormat] = useState<'12h' | '24h'>('12h')
  const [showSeconds, setShowSeconds] = useState(true)
  const [showDate, setShowDate] = useState(false)

  useEffect(() => {
    // Load initial settings
    const savedFormat = localStorage.getItem('chameleon_time_format') as '12h' | '24h'
    if (savedFormat) setFormat(savedFormat)
    
    const savedSeconds = localStorage.getItem('chameleon_show_seconds') !== 'false'
    setShowSeconds(savedSeconds)
    
    const savedDate = localStorage.getItem('chameleon_show_date') === 'true'
    setShowDate(savedDate)

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'chameleon_time_format') setFormat(e.newValue as '12h' | '24h')
      if (e.key === 'chameleon_show_seconds') setShowSeconds(e.newValue !== 'false')
      if (e.key === 'chameleon_show_date') setShowDate(e.newValue === 'true')
    }

    const handleCustomChange = () => {
      const savedFormat = localStorage.getItem('chameleon_time_format') as '12h' | '24h'
      if (savedFormat) setFormat(savedFormat)
      
      const savedSeconds = localStorage.getItem('chameleon_show_seconds') !== 'false'
      setShowSeconds(savedSeconds)
      
      const savedDate = localStorage.getItem('chameleon_show_date') === 'true'
      setShowDate(savedDate)
    }

    window.addEventListener('storage', handleStorageChange)
    window.addEventListener('chameleon_time_settings_changed', handleCustomChange)

    const unsubscribe = subscribeNavClock((newTime) => setTime(newTime))

    return () => {
      unsubscribe()
      window.removeEventListener('storage', handleStorageChange)
      window.removeEventListener('chameleon_time_settings_changed', handleCustomChange)
    }
  }, [])

  if (!time) return null

  return (
    <div className="flex flex-row items-center gap-1.5 justify-center text-[10.5px] font-mono font-bold text-foreground border border-border/40 bg-foreground/5 px-2.5 py-0.5 rounded-full select-none flex-shrink-0 min-w-max shadow-sm">
      {showDate && (
        <span className="md:hidden text-[9.5px] text-foreground/90 uppercase tracking-tight self-end relative top-[0.5px]">
          {time.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
        </span>
      )}
      <span className="leading-none text-primary">
        {time.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: showSeconds ? '2-digit' : undefined,
          hour12: format === '12h'
        })}
      </span>
    </div>
  )
}

export default function Navigation() {
  const pathname = usePathname()
  const isIdeRoute = pathname === "/ide" || Boolean(pathname?.startsWith("/ide/"))
  const [isOpen, setIsOpen] = useState(false)
  const { theme, setTheme } = useTheme()
  const [scrolled, setScrolled] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [isSpecializationsOpen, setIsSpecializationsOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [ideNavCollapsed, setIdeNavCollapsed] = useState(false)


  const specializations = [
    {
      name: "Computing and Data Sciences",
      href: "/specialization/computing-data-sciences",
      description: "Advanced computing and data science methodologies"
    },
    {
      name: "Cybersecurity",
      href: "/specialization/cybersecurity",
      description: "Protecting information systems and networks"
    },
    {
      name: "Intelligent Systems",
      href: "/specialization/artificial-intelligence",
      description: "Advanced AI systems and intelligent automation"
    },
    {
      name: "Media Analytics",
      href: "/specialization/media-analytics",
      description: "Analyzing and interpreting media content"
    },
    {
      name: "Business Analytics",
      href: "/specialization/business-analytics",
      description: "Data-driven business intelligence and analytics"
    },
    {
      name: "Healthcare Informatics",
      href: "/specialization/healthcare-informatics",
      description: "Leveraging data and technology to improve patient care"
    },
  ]

  const scrollThrottled = useRef(false)
  const mobileMenuRef = useRef<HTMLDivElement | null>(null)
  const savedScrollY = useRef<number | null>(null)

  useEffect(() => {
    setMounted(true)

    const handleScroll = () => {
      if (!scrollThrottled.current) {
        scrollThrottled.current = true
        requestAnimationFrame(() => {
          const isScrolled = window.scrollY > 20
          setScrolled(prev => prev !== isScrolled ? isScrolled : prev)
          scrollThrottled.current = false
        })
      }
    }
    window.addEventListener("scroll", handleScroll, { passive: true })
    
    const checkSession = async () => {
      const session = await getStudentSession()
      if (session) {
        setUser(session)
      }
    }
    checkSession()

    return () => {
      window.removeEventListener("scroll", handleScroll)
    }
  }, [])

  // Close mobile menu when clicking outside or pressing Escape
  useEffect(() => {
    if (!isOpen) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(target)) {
        setIsOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [isOpen])

  // Handle clicks outside the specializations menu
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element
      if (isSpecializationsOpen && !target.closest('.specializations-menu') && !target.closest('.specializations-trigger')) {
        setIsSpecializationsOpen(false)
      }
    }

    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isSpecializationsOpen) {
        setIsSpecializationsOpen(false)
      }
    }

    if (isSpecializationsOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleEscapeKey)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscapeKey)
    }
  }, [isSpecializationsOpen])

  const lenis = useLenis()

  // Disable background scrolling while mobile menu or specializations menu is open (preserve scroll position)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return

    const shouldLock = isOpen || isSpecializationsOpen;

    if (shouldLock) {
      lenis?.stop()
      if (savedScrollY.current === null) {
        savedScrollY.current = window.scrollY
      }
      document.body.style.position = 'fixed'
      document.body.style.top = `-${savedScrollY.current}px`
      document.body.style.left = '0'
      document.body.style.right = '0'
      document.documentElement.style.overflow = 'hidden'
    } else {
      if (savedScrollY.current !== null) {
        const y = savedScrollY.current
        document.body.style.position = ''
        document.body.style.top = ''
        document.body.style.left = ''
        document.body.style.right = ''
        document.documentElement.style.overflow = ''
        window.scrollTo(0, y)
        savedScrollY.current = null
      } else {
        document.documentElement.style.overflow = ''
      }
      lenis?.start()
    }

    return () => {
      document.body.style.position = ''
      document.body.style.top = ''
      document.body.style.left = ''
      document.body.style.right = ''
      document.documentElement.style.overflow = ''
      lenis?.start()
    }
  }, [isOpen, isSpecializationsOpen, lenis])

  // Close menus when route changes (or on large resizes)
  useEffect(() => {
    setIsOpen(false)
    setIsSpecializationsOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!isIdeRoute) {
      setIdeNavCollapsed(false)
      return
    }

    setIdeNavCollapsed(readIdeNavCollapsed())

    const handleVisibilityChange = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail
      setIdeNavCollapsed(
        typeof detail === "boolean" ? detail : readIdeNavCollapsed()
      )
    }
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === IDE_NAV_COLLAPSED_KEY) {
        setIdeNavCollapsed(event.newValue === "true")
      }
    }

    window.addEventListener(IDE_NAV_COLLAPSED_EVENT, handleVisibilityChange)
    window.addEventListener("storage", handleStorageChange)
    return () => {
      window.removeEventListener(IDE_NAV_COLLAPSED_EVENT, handleVisibilityChange)
      window.removeEventListener("storage", handleStorageChange)
    }
  }, [isIdeRoute])

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024 && isOpen) {
        setIsOpen(false)
      }
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [isOpen])

  const handleLogout = async () => {
    try {
      const supabase = createBrowserClient()
      await supabase.auth.signOut({ scope: 'global' })
      
      localStorage.clear()
      sessionStorage.clear()
      
      setUser(null)
      window.location.href = '/'
    } catch (error) {
      console.error('Logout error:', error)
      window.location.href = '/'
    }
  }

  const handleNavigation = (e: React.MouseEvent<HTMLAnchorElement>, item: typeof navItems[0]) => {
    if (item.name === "Specializations") {
      e.preventDefault()
      setIsSpecializationsOpen(!isSpecializationsOpen)
      return
    }
  }

  // Hide completely on quiz interface, auth pages, and Marline/Explo assistant pages
  if (pathname?.startsWith("/quiz/") || pathname?.startsWith("/auth") || pathname?.startsWith("/marline") || pathname?.startsWith("/explo")) {
    return null
  }

  const isNavHidden = Boolean(isIdeRoute && ideNavCollapsed)

  return (
    <>
      <header
        id="chameleon-site-navigation"
        aria-hidden={isNavHidden || undefined}
        className="fixed top-4 left-1/2 z-[100] w-[calc(100%-2rem)] max-w-7xl pointer-events-none transition-[transform,opacity] duration-500"
        style={{
          transform: isNavHidden
            ? "translate(-50%, calc(-100% - 2.25rem))"
            : "translate(-50%, 0)",
          opacity: isNavHidden ? 0 : 1,
          transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
          willChange: "transform, opacity",
        }}
      >
        <div
           className={`${isNavHidden ? "pointer-events-none" : "pointer-events-auto"} h-16 md:h-16 rounded-full border transition-all duration-300 bg-background/90 ${
             scrolled 
               ? "shadow-lg shadow-black/10 dark:shadow-black/50 border-primary/30 scale-[0.97] -translate-y-0.5" 
               : "border-border/40 scale-100 translate-y-0"
           } ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-8'}`}
           style={{
             transformOrigin: "center top",
             willChange: "transform",
             transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
           }}
        >
          <div className="w-full h-full px-4 sm:px-6 relative">
            <div className="flex items-center justify-between h-full">
              {/* Logo */}
              <div className="flex items-center gap-3 shrink-0">
                <Link href="/" className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                  <div className="rounded-full bg-primary shrink-0">
                    <div className="relative">
                      <Image
                        src="/images/chameleon.png"
                        alt="Logo"
                        width={40}
                        height={40}
                        className="object-cover rounded-full invert dark:invert-0"
                      />
                    </div>
                  </div>
                  <span className="text-lg xl:text-xl font-bold hidden sm:inline-block tracking-tight">Chameleon</span>
                </Link>
                <div className="hidden xl:block">
                  <NavClock />
                </div>
              </div>

            {/* Mobile Clock (Centered) */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 lg:hidden pointer-events-none">
              <NavClock />
            </div>

            {/* Desktop Navigation — pure CSS entrance */}
            <nav
              className={`hidden lg:flex items-center gap-1 xl:gap-2 ${mounted ? 'animate-nav-items' : 'opacity-0'}`}
            >
              {navItems.map((item) => (
                <div key={item.name} className="shrink-0">
                  {item.name === "Specializations" ? (
                    <div className="relative">
                      <button
                        onClick={() => setIsSpecializationsOpen(!isSpecializationsOpen)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-foreground/80 hover:text-foreground hover:bg-muted/70 transition-all duration-200 group specializations-trigger whitespace-nowrap text-sm font-medium"
                      >
                        <item.icon className="w-4 h-4 shrink-0 group-hover:scale-110 transition-transform duration-200" />
                        <span className="relative whitespace-nowrap">{item.name}</span>
                        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isSpecializationsOpen ? 'rotate-180' : ''}`} />
                      </button>

                      {isSpecializationsOpen && (
                        <div
                          className="absolute top-full left-0 mt-2 w-80 max-h-[60vh] overflow-y-auto custom-scrollbar overscroll-contain pointer-events-auto bg-popover/95 backdrop-blur-md border border-border/40 rounded-2xl shadow-2xl specializations-menu z-50 animate-dropdown-enter"
                          data-lenis-prevent="true"
                        >
                          <div className="p-3">
                            <h3 className="font-semibold mb-2 text-xs uppercase tracking-wider text-muted-foreground px-2">Available Specializations</h3>
                            <div className="space-y-1">
                              {specializations.map((spec) => (
                                <div key={spec.name}>
                                  <Link href={spec.href} onClick={() => setIsSpecializationsOpen(false)} className="block p-3 rounded-xl hover:bg-muted/80 transition-colors duration-200 group">
                                    <div className="font-medium group-hover:text-primary transition-colors text-sm">{spec.name}</div>
                                    <div className="text-muted-foreground text-xs mt-0.5 line-clamp-2">{spec.description}</div>
                                  </Link>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : item.name === "Explo" ? (
                    <a href={item.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-foreground/80 hover:text-foreground hover:bg-muted/70 transition-all duration-200 group whitespace-nowrap text-sm font-medium">
                      <item.icon className="w-4 h-4 shrink-0 group-hover:scale-110 transition-transform duration-200" />
                      <span className="relative whitespace-nowrap">{item.name}</span>
                    </a>
                  ) : (
                    <Link href={item.href} onClick={(e) => handleNavigation(e, item)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-foreground/80 hover:text-foreground hover:bg-muted/70 transition-all duration-200 group whitespace-nowrap text-sm font-medium">
                      <item.icon className="w-4 h-4 shrink-0 group-hover:scale-110 transition-transform duration-200" />
                      <span className="relative whitespace-nowrap">{item.name}</span>
                    </Link>
                  )}
                </div>
              ))}
            </nav>

            {/* Auth Buttons or User Profile */}
            <div className={`hidden lg:flex items-center gap-2.5 xl:gap-4 shrink-0 ${mounted ? 'animate-nav-auth' : 'opacity-0'}`}>
              {user ? (
                <div className="flex items-center gap-2.5 xl:gap-4 shrink-0">
                  <NotificationBell />
                  <Link href="/profile" className="relative group shrink-0">
                    <AvatarBorder isAdmin={user.is_admin} className="w-9 h-9 xl:w-10 xl:h-10 shadow-lg">
                      {user.profile_image ? (
                        <Image
                          src={user.profile_image}
                          alt={user.username || 'User'}
                          width={40}
                          height={40}
                          unoptimized
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                          <span className="font-bold text-sm">{user.username?.charAt(0)?.toUpperCase() || 'U'}</span>
                        </div>
                      )}
                    </AvatarBorder>
                  </Link>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                    className="rounded-full shadow-sm w-9 h-9 shrink-0"
                    aria-label="Toggle theme"
                  >
                    <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0 text-primary" />
                    <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100 text-primary" />
                    <span className="sr-only">Toggle theme</span>
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <Link href="/auth/signin">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-foreground/70 hover:text-foreground hover:bg-muted transition-all duration-300 text-sm whitespace-nowrap"
                    >
                      <LogIn className="w-4 h-4 mr-1.5 shrink-0" />
                      Login
                    </Button>
                  </Link>
                  <Link href="/auth/signup">
                    <Button
                      size="sm"
                      className="bg-primary text-primary-foreground hover:bg-primary/90 border-0 shadow-lg transition-all duration-300 text-sm whitespace-nowrap"
                    >
                      <UserPlus className="w-4 h-4 mr-1.5 shrink-0" />
                      Sign Up
                    </Button>
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile Actions */}
            <div className="lg:hidden flex items-center gap-1.5 sm:gap-2 z-50 shrink-0">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="rounded-full shadow-sm w-8 h-8 sm:w-9 sm:h-9 shrink-0"
                aria-label="Toggle theme"
              >
                <Sun className="h-3.5 w-3.5 sm:h-4 sm:w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0 text-primary" />
                <Moon className="absolute h-3.5 w-3.5 sm:h-4 sm:w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100 text-primary" />
                <span className="sr-only">Toggle theme</span>
              </Button>
              {user && <NotificationBell />}
              <button
                onClick={() => setIsOpen(!isOpen)}
                className="p-1.5 hover:bg-muted rounded-lg transition-colors duration-300"
                aria-label="Toggle menu"
              >
                <div className="w-6 h-6 flex items-center justify-center">
                  {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

        {/* Mobile Menu — CSS animation, no backdrop-blur on mobile */}
        {isOpen && (
          <div
            ref={(el) => { mobileMenuRef.current = el }}
            className="absolute pointer-events-auto mt-4 top-full left-0 right-0 lg:hidden max-h-[calc(100vh-6rem)] overflow-y-auto custom-scrollbar overscroll-contain rounded-[2rem] border border-border/40 bg-background/95 shadow-2xl z-[100] animate-mobile-menu-enter"
            data-lenis-prevent="true"
          >
            <div className="container mx-auto px-4 py-6">
              <div className="flex flex-col gap-4">
                {navItems.map((item) => (
                  <div key={item.name}>
                    {item.name === "Specializations" ? (
                      <div>
                        <button
                          onClick={() => setIsSpecializationsOpen(!isSpecializationsOpen)}
                          className="flex items-center gap-3 text-foreground/70 hover: p-3 rounded-lg hover:bg-muted transition-all duration-300 w-full justify-between specializations-trigger"
                        >
                          <div className="flex items-center gap-3">
                            <item.icon className="w-5 h-5" />
                            <span>{item.name}</span>
                          </div>
                          <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isSpecializationsOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {/* Mobile Specializations Menu */}
                        {isSpecializationsOpen && (
                          <div
                            className="ml-8 mt-2 space-y-2 animate-accordion-enter specializations-menu"
                          >
                            {specializations.map((spec) => (
                              <div key={spec.name}>
                                <Link
                                  href={spec.href}
                                  onClick={() => {
                                    setIsSpecializationsOpen(false)
                                    setIsOpen(false)
                                  }}
                                  className="block p-3 rounded-lg hover:bg-muted transition-colors duration-200"
                                >
                                  <div className=" font-medium hover:text-purple-300 transition-colors">
                                    {spec.name}
                                  </div>
                                  <div className="text-muted-foreground text-sm mt-1">
                                    {spec.description}
                                  </div>
                                </Link>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : item.name === "Explo" ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setIsOpen(false)}
                        className="flex items-center gap-3 text-foreground/70 hover: p-3 rounded-lg hover:bg-muted transition-all duration-300"
                      >
                        <item.icon className="w-5 h-5" />
                        <span>{item.name}</span>
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        onClick={(e) => {
                          handleNavigation(e, item)
                          setIsOpen(false)
                        }}
                        className="flex items-center gap-3 text-foreground/70 hover: p-3 rounded-lg hover:bg-muted transition-all duration-300"
                      >
                        <item.icon className="w-5 h-5" />
                        <span>{item.name}</span>
                      </Link>
                    )}
                  </div>
                ))}
                
                <div className="border-t border-border pt-4 mt-2">
                  {user ? (
                    <div className="flex flex-col gap-3">
                      <Link 
                        href="/profile" 
                        onClick={() => setIsOpen(false)}
                        className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-all duration-300"
                      >
                        <AvatarBorder isAdmin={user.is_admin} className="w-10 h-10 shadow-lg">
                          {user.profile_image ? (
                            <Image
                              src={user.profile_image}
                              alt={user.username || 'User'}
                              width={40}
                              height={40}
                              unoptimized
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                              <span className="font-bold text-sm">{user.username?.charAt(0)?.toUpperCase() || 'U'}</span>
                            </div>
                          )}
                        </AvatarBorder>
                        <div className="flex items-center gap-2">
                          <span>{formatTAName(user.username, user.current_level)}</span>
                          {(user.status === 'graduated' || user.current_level === null) && (
                            <span className="text-[10px] bg-amber-500/10 text-amber-500 border border-amber-500/30 px-1.5 py-0.5 rounded font-bold inline-flex items-center gap-1">
                              <GraduationCap className="w-3 h-3" /> Alumni
                            </span>
                          )}
                        </div>
                      </Link>
                      <Button
                        onClick={() => {
                          handleLogout()
                          setIsOpen(false)
                        }}
                        variant="ghost"
                        className="w-full justify-start text-foreground/70 hover: hover:bg-muted"
                      >
                        <LogOut className="w-4 h-4 mr-2" />
                        Logout
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <Link href="/auth/signin" onClick={() => setIsOpen(false)}>
                        <Button
                          variant="ghost"
                          className="w-full justify-start text-foreground/70 hover: hover:bg-muted"
                        >
                          <LogIn className="w-4 h-4 mr-2" />
                          Login
                        </Button>
                      </Link>
                      <Link href="/auth/signup" onClick={() => setIsOpen(false)}>
                        <Button className="w-full justify-start bg-primary text-primary-foreground hover:bg-primary/90 border-0">
                          <UserPlus className="w-4 h-4 mr-2" />
                          Sign Up
                        </Button>
                      </Link>
                    </div>
                  )}

                  {/* Mobile Drawer Theme Mode Toggle */}
                  <div className="flex items-center justify-between p-3 rounded-lg hover:bg-muted transition-colors mt-2 border-t border-border/40 pt-3">
                    <span className="text-foreground/70 font-medium text-sm">Appearance</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                      className="rounded-full gap-2 text-xs"
                      aria-label="Toggle theme"
                    >
                      {theme === 'dark' ? (
                        <>
                          <Moon className="w-3.5 h-3.5 text-primary" /> Dark
                        </>
                      ) : (
                        <>
                          <Sun className="w-3.5 h-3.5 text-primary" /> Light
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Spacer to prevent content from hiding behind fixed nav */}
      {pathname !== '/' && (
        <div
          aria-hidden="true"
          className={`transition-[height] duration-500 ${
            isNavHidden ? "h-0" : "h-16 md:h-20"
          }`}
          style={{ transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)" }}
        />
      )}
    </>
  )
}
