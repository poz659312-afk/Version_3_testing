'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { subscribeRealtimeSafely } from '@/lib/realtime-safe'
import { decryptSpaceText, decryptSpaceArray } from '@/lib/space-encryption'
import { cn } from '@/lib/utils'
import { useLenis } from 'lenis/react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Users, 
  MessageSquare, 
  ArrowLeft, 
  ArrowDown, 
  Send, 
  BookOpen, 
  Award, 
  Swords, 
  Clock, 
  UserCheck, 
  LogOut, 
  CheckCircle,
  HelpCircle,
  AlertCircle,
  Crown,
  Sparkles,
  Loader2,
  Plus,
  Shield,
  ShieldOff,
  Trash2,
  Tv,
  BrainCircuit,
  VolumeX,
  Volume2,
  FolderOpen,
  Pin,
  Trophy,
  Flame,
  Hourglass,
  Play,
  Pause,
  ExternalLink,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Settings,
  Edit3,
  Eye,
  FileText,
  Share2,
  Copy,
  Check,
  Medal,
  Target,
  Gift,
  Zap,
  CornerDownRight,
  Reply,
  X,
  Maximize2,
  Minimize2,
  Columns,
  Download,
  Search,
  CheckSquare,
  Code,
  Heading1,
  Heading2,
  Highlighter,
  List
} from 'lucide-react'
import SummaryRenderer from '@/components/SummaryRenderer'
import { 
  getRoomDetails,
  getEarlierRoomMessages,
  getRoomMembers,
  getRoomChallenges,
  getRoomTasks,
  leaveStudyRoom, 
  sendRoomMessage, 
  updateScratchpad, 
  startQuizChallenge,
  approveMember,
  rejectMember,
  removeMember,
  updateRoomSettings,
  deleteStudyRoom,
  toggleMemberRole,
  setFocusStatus,
  updateStudyTime,
  toggleMessageReaction,
  createRoomPoll,
  voteOnPoll,
  togglePinPoll,
  createDailyChallenge,
  updateDailyChallengeProgress,
  createChatQuiz,
  submitQuizAnswer,
  removeRoomResource,
  incrementResourceViews
} from '../actions'
import dynamic from 'next/dynamic'

const PDFViewer = dynamic(() => import('@/components/PDFViewer'), { ssr: false })

const formatMessageTime = (dateStr: string) => {
  try {
    const d = new Date(dateStr)
    const now = new Date()
    const diffTime = Math.abs(now.getTime() - d.getTime())
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    
    const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    
    if (d.toDateString() === now.toDateString()) {
      return timeStr
    } else if (diffDays <= 1) {
      return `Yesterday, ${timeStr}`
    } else {
      return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${timeStr}`
    }
  } catch (e) {
    return ''
  }
}

interface StudySpaceClientProps {
  initialDetails: any
  roomId: string
}

export default function StudySpaceClient({
  initialDetails,
  roomId
}: StudySpaceClientProps) {
  const router = useRouter()
  const [isPending, setIsPending] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)

  const handleCopyLink = () => {
    const url = typeof window !== 'undefined' ? window.location.href : `https://chameleon-nu.vercel.app/study-spaces/${roomId}`
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url)
    }
    setCopiedLink(true)
    toast.success('Study space link copied to clipboard!')
    setTimeout(() => setCopiedLink(false), 2200)
  }

  useEffect(() => {
    setMounted(true)
  }, [])
  
  // Data states
  const [room, setRoom] = useState(initialDetails?.room || {})
  const [members, setMembers] = useState(initialDetails?.members || [])
  const [messages, setMessages] = useState(initialDetails?.messages || [])
  const [showScrollButton, setShowScrollButton] = useState(false)
  const [challenges, setChallenges] = useState(initialDetails?.challenges || [])
  const [polls, setPolls] = useState<any[]>(initialDetails?.polls || [])
  const [dailyChallenges, setDailyChallenges] = useState<any[]>(initialDetails?.dailyChallenges || [])
  const [chatQuizzes, setChatQuizzes] = useState<any[]>(initialDetails?.chatQuizzes || [])
  const [resources, setResources] = useState<any[]>(initialDetails?.resources || [])
  const [messageReactions, setMessageReactions] = useState<any[]>(initialDetails?.messageReactions || [])
  const [availableQuizzes] = useState(initialDetails?.availableQuizzes || [])
  const currentUserId = initialDetails?.currentUserId
  const [isEditingNotes, setIsEditingNotes] = useState(false)

  const currentMember = members.find((m: any) => m.user?.auth_id === currentUserId || m.user_id === currentUserId)
  const isOwner = room.created_by === currentUserId || currentMember?.role === 'creator'
  const isAdmin = currentMember?.role === 'admin'
  const canManage = isOwner || isAdmin

  const [settingsName, setSettingsName] = useState(room.name || '')
  const [settingsDesc, setSettingsDesc] = useState(room.description || '')
  const [settingsVisibility, setSettingsVisibility] = useState(room.visibility || 'public')
  const [settingsJoinApproval, setSettingsJoinApproval] = useState(room.join_approval || 'immediate')
  const [settingsOnlyAdminsChat, setSettingsOnlyAdminsChat] = useState(room.only_admins_can_send_messages || false)
  const [isSavingSettings, setIsSavingSettings] = useState(false)

  const [selectedProfile, setSelectedProfile] = useState<any>(null)
  const [showProfileModal, setShowProfileModal] = useState(false)

  // Confirmation dialog states
  const [showRemoveDialog, setShowRemoveDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [showPromoteDialog, setShowPromoteDialog] = useState(false)
  const [pendingActionUser, setPendingActionUser] = useState<any>(null)
  const [pendingPromoteRole, setPendingPromoteRole] = useState<'admin' | 'member'>('admin')
  const [confirmDeleteText, setConfirmDeleteText] = useState('')

  // --- FOCUS MODE STATES ---
  const [isFocusing, setIsFocusing] = useState(currentMember?.is_focusing || false)
  const [focusTimerDuration, setFocusTimerDuration] = useState<number>(25) // Default 25 min Pomodoro
  const [focusTimerRemaining, setFocusTimerRemaining] = useState<number>(0)
  const [focusTimerInterval, setFocusTimerInterval] = useState<any>(null)

  // --- STUDY TRACKER STATE ---
  const [studySecondsElapsed, setStudySecondsElapsed] = useState<number>(0)
  const lastEgressTimeRef = useRef<number>(Date.now())

  // --- TAB & VIEW LAYOUT NAVIGATION ---
  const [activeTab, setActiveTab] = useState('notes') // 'notes' | 'quizzes' | 'polls' | 'daily' | 'resources' | 'settings'
  const [chatTab, setChatTab] = useState('all') // 'all' | 'questions'
  const [chatInput, setChatInput] = useState('')
  const [isQuestionInput, setIsQuestionInput] = useState(false)
  const [viewLayout, setViewLayout] = useState<'split' | 'workspace' | 'chat'>('split')
  const [mobileTab, setMobileTab] = useState<'chat' | 'workspace'>('workspace')

  // --- LIVE PRESENCE ---
  const [onlineUsers, setOnlineUsers] = useState<any[]>([])

  // --- CHAT SEARCH & REPLY ---
  const [isChatSearching, setIsChatSearching] = useState(false)
  const [chatSearchQuery, setChatSearchQuery] = useState('')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [replyingTo, setReplyingTo] = useState<{ id: string; username: string; content: string } | null>(null)

  // --- NOTES ZEN MODE ---
  const [isZenNotes, setIsZenNotes] = useState(false)

  // --- DAILY TASKS FILTER ---
  const [taskFilter, setTaskFilter] = useState<'all' | 'in_progress' | 'completed'>('all')

  // --- DRIVE SEARCH ---
  const [resourceSearch, setResourceSearch] = useState('')

  const filteredResources = useMemo(() => {
    if (!resourceSearch.trim()) return resources
    const q = resourceSearch.toLowerCase()
    return resources.filter((file: any) => file.name?.toLowerCase().includes(q))
  }, [resources, resourceSearch])

  const filteredDailyChallenges = useMemo(() => {
    if (taskFilter === 'all') return dailyChallenges
    return dailyChallenges.filter((challenge: any) => {
      const myProgress = challenge.progress?.find((p: any) => p.user_id === currentUserId)
      const currentProgressVal = myProgress?.progress || 0
      const isDone = currentProgressVal >= 100
      if (taskFilter === 'completed') return isDone
      if (taskFilter === 'in_progress') return !isDone
      return true
    })
  }, [dailyChallenges, taskFilter, currentUserId])

  // --- MENTIONS STATE & HELPERS ---
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [suggestionQuery, setSuggestionQuery] = useState('')
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0)

  const approvedMembers = useMemo(() => {
    return members.filter((m: any) => m.status === 'approved' && m.user)
  }, [members])

  const filteredSuggestions = useMemo(() => {
    const list = [
      {
        user: {
          username: 'all',
          profile_image: null,
          specialization: 'Mention everyone in this space'
        }
      },
      ...approvedMembers
    ]
    if (!suggestionQuery) return list
    return list.filter((m: any) => 
      m.user?.username?.toLowerCase().includes(suggestionQuery.toLowerCase())
    )
  }, [approvedMembers, suggestionQuery])

  const handleMentionClick = (username: string) => {
    const matchedMember = members.find((m: any) => m.user?.username?.toLowerCase() === username.toLowerCase())
    if (matchedMember?.user) {
      setSelectedProfile(matchedMember.user)
      setShowProfileModal(true)
    }
  }

  const renderMessageContent = (content: string) => {
    if (!content) return content

    // Escape regex characters helper and fetch room member usernames
    const escapedUsernames = ['all', ...members.map((m: any) => m.user?.username).filter(Boolean)]
      .map(u => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .sort((a, b) => b.length - a.length)

    if (escapedUsernames.length === 0) return content

    const mentionRegex = new RegExp(`@(${escapedUsernames.join('|')})`, 'gi')
    const parts = []
    let lastIndex = 0
    let match

    while ((match = mentionRegex.exec(content)) !== null) {
      const matchIndex = match.index
      const username = match[1]

      if (matchIndex > lastIndex) {
        parts.push(content.slice(lastIndex, matchIndex))
      }

      if (username.toLowerCase() === 'all') {
        parts.push(
          <span key={matchIndex} className="text-amber-400 font-bold bg-amber-400/10 px-1 py-0.5 rounded">
            @all
          </span>
        )
      } else {
        const matchedMember = members.find((m: any) => m.user?.username?.toLowerCase() === username.toLowerCase())
        if (matchedMember?.user) {
          parts.push(
            <button
              key={matchIndex}
              type="button"
              onClick={() => handleMentionClick(username)}
              className="font-semibold px-1 py-0.5 rounded cursor-pointer transition-colors text-sky-400 hover:text-sky-300 bg-sky-400/10 hover:bg-sky-400/20"
            >
              @{matchedMember.user.username}
            </button>
          )
        } else {
          parts.push(`@${username}`)
        }
      }

      lastIndex = mentionRegex.lastIndex
    }

    if (lastIndex < content.length) {
      parts.push(content.slice(lastIndex))
    }

    return parts.length > 0 ? parts : content
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setChatInput(val)

    // Broadcast typing status
    if (val.trim().length > 0) {
      if (!isTypingSentRef.current) {
        broadcastTyping(true)
      }
      if (typingBroadcastTimeoutRef.current) {
        clearTimeout(typingBroadcastTimeoutRef.current)
      }
      typingBroadcastTimeoutRef.current = setTimeout(() => {
        broadcastTyping(false)
      }, 3000)
    } else {
      if (isTypingSentRef.current) {
        broadcastTyping(false)
        if (typingBroadcastTimeoutRef.current) {
          clearTimeout(typingBroadcastTimeoutRef.current)
        }
      }
    }

    const caretPos = e.target.selectionStart || 0
    const textBeforeCaret = val.slice(0, caretPos)
    const lastAtIdx = textBeforeCaret.lastIndexOf('@')

    if (lastAtIdx !== -1 && (lastAtIdx === 0 || textBeforeCaret[lastAtIdx - 1] === ' ')) {
      const query = textBeforeCaret.slice(lastAtIdx + 1)
      if (query.includes(' ')) {
        setShowSuggestions(false)
      } else {
        setSuggestionQuery(query)
        setShowSuggestions(true)
        setSelectedSuggestionIndex(0)
      }
    } else {
      setShowSuggestions(false)
    }
  }

  const selectSuggestion = (username: string) => {
    const val = chatInput
    const lastAtIdx = val.lastIndexOf('@')
    if (lastAtIdx !== -1) {
      const beforeAt = val.slice(0, lastAtIdx)
      const afterAt = val.slice(lastAtIdx)
      const spaceIdx = afterAt.indexOf(' ')
      const restOfText = spaceIdx !== -1 ? afterAt.slice(spaceIdx) : ''
      const newText = beforeAt + '@' + username + (restOfText || ' ')
      setChatInput(newText)
    }
    setShowSuggestions(false)
  }

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSuggestions && filteredSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedSuggestionIndex(prev => (prev + 1) % filteredSuggestions.length)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedSuggestionIndex(prev => (prev - 1 + filteredSuggestions.length) % filteredSuggestions.length)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const selected = filteredSuggestions[selectedSuggestionIndex]
        selectSuggestion(selected.user.username)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        setShowSuggestions(false)
      }
    }
  }

  const [scratchpad, setScratchpad] = useState(room.scratchpad_content || '')
  const [showLeaveDialog, setShowLeaveDialog] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  
  // --- QUIZ LAUNCH STATES ---
  const [openChallenge, setOpenChallenge] = useState(false)
  const [selectedQuizCode, setSelectedQuizCode] = useState('')

  // --- POLL CREATOR STATES ---
  const [pollQuestion, setPollQuestion] = useState('')
  const [pollOptions, setPollOptions] = useState(['', ''])
  const [pollMultiChoice, setPollMultiChoice] = useState(false)
  const [openPollCreator, setOpenPollCreator] = useState(false)

  // --- DAILY CHALLENGE CREATOR STATES ---
  const [dcTitle, setDcTitle] = useState('')
  const [dcDesc, setDcDesc] = useState('')
  const [dcXp, setDcXp] = useState(100)
  const [openDcCreator, setOpenDcCreator] = useState(false)

  // --- CHAT QUIZ CREATOR STATES ---
  const [quizQuestion, setQuizQuestion] = useState('')
  const [quizOptions, setQuizOptions] = useState(['', '', '', ''])
  const [quizAnswer, setQuizAnswer] = useState('')
  const [quizCountdown, setQuizCountdown] = useState(30)
  const [openQuizCreator, setOpenQuizCreator] = useState(false)

  // --- RESOURCE PREVIEWER STATE ---
  const [previewPdfFile, setPreviewPdfFile] = useState<any>(null)

  const lenis = useLenis()

  const anyModalOpen = !!(
    showProfileModal ||
    showRemoveDialog ||
    showDeleteDialog ||
    showPromoteDialog ||
    showLeaveDialog ||
    openChallenge ||
    openPollCreator ||
    openDcCreator ||
    openQuizCreator ||
    previewPdfFile
  )

  useEffect(() => {
    if (anyModalOpen) {
      if (lenis) lenis.stop()
      document.documentElement.classList.add('lenis-stopped')
    } else {
      if (lenis) lenis.start()
      document.documentElement.classList.remove('lenis-stopped')
    }
    return () => {
      if (lenis) lenis.start()
      document.documentElement.classList.remove('lenis-stopped')
    }
  }, [anyModalOpen, lenis])

  // Collaboration references
  const isEditingRef = useRef(false)
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const chatContainerRef = useRef<HTMLDivElement>(null)
  
  // Typing indicator refs and state
  const typingChannelRef = useRef<any>(null)
  const typingBroadcastTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const isTypingSentRef = useRef(false)
  const [typingUsers, setTypingUsers] = useState<{ userId: string; username: string }[]>([])

  const broadcastTyping = (isTyping: boolean) => {
    if (typingChannelRef.current && currentUserId && currentMember?.user?.username) {
      typingChannelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: {
          userId: currentUserId,
          username: currentMember.user.username,
          isTyping
        }
      })
      isTypingSentRef.current = isTyping
    }
  }

  // Refs for stabilizing subscriptions dependency array
  const membersRef = useRef(members)
  useEffect(() => {
    membersRef.current = members
  }, [members])

  const isFocusingRef = useRef(isFocusing)
  useEffect(() => {
    isFocusingRef.current = isFocusing
  }, [isFocusing])

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const lastSavedContentRef = useRef(room.scratchpad_content || '')
  const notesTextareaRef = useRef<HTMLTextAreaElement>(null)

  const insertText = (before: string, after: string = '', defaultValue: string = '') => {
    const textarea = notesTextareaRef.current
    if (!textarea) return

    textarea.focus()
    const startPos = textarea.selectionStart
    const endPos = textarea.selectionEnd
    const selectedText = textarea.value.substring(startPos, endPos)
    const textToInsert = before + (selectedText || defaultValue) + after

    try {
      const success = document.execCommand('insertText', false, textToInsert)
      if (success) {
        setScratchpad(textarea.value)
        isEditingRef.current = true
        setHasUnsavedChanges(textarea.value !== lastSavedContentRef.current)
        return
      }
    } catch (e) {
      console.warn('execCommand failed, falling back to manual replacement:', e)
    }

    const newValue = 
      textarea.value.substring(0, startPos) + 
      textToInsert + 
      textarea.value.substring(endPos)

    setScratchpad(newValue)
    isEditingRef.current = true
    setHasUnsavedChanges(newValue !== lastSavedContentRef.current)

    setTimeout(() => {
      textarea.focus()
      const newCursorPos = startPos + before.length + (selectedText || defaultValue).length + after.length
      textarea.setSelectionRange(newCursorPos, newCursorPos)
    }, 50)
  }

  // Sound Synth Helper
  const playSystemSound = (type: 'message' | 'focus-end' | 'success' | 'click') => {
    if (typeof window === 'undefined' || !soundEnabled) return
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)()
      const osc = audioCtx.createOscillator()
      const gain = audioCtx.createGain()
      osc.connect(gain)
      gain.connect(audioCtx.destination)

      if (type === 'message') {
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime) // D5
        gain.gain.setValueAtTime(0.05, audioCtx.currentTime)
        osc.start()
        osc.stop(audioCtx.currentTime + 0.08)
      } else if (type === 'click') {
        osc.type = 'sine'
        osc.frequency.setValueAtTime(800, audioCtx.currentTime)
        gain.gain.setValueAtTime(0.02, audioCtx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.04)
        osc.start()
        osc.stop(audioCtx.currentTime + 0.04)
      } else if (type === 'focus-end') {
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(440, audioCtx.currentTime) // A4
        osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.4) // A5
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4)
        osc.start()
        osc.stop(audioCtx.currentTime + 0.5)
      } else if (type === 'success') {
        osc.type = 'sine'
        osc.frequency.setValueAtTime(523.25, audioCtx.currentTime) // C5
        osc.frequency.setValueAtTime(659.25, audioCtx.currentTime + 0.1) // E5
        osc.frequency.setValueAtTime(783.99, audioCtx.currentTime + 0.2) // G5
        gain.gain.setValueAtTime(0.08, audioCtx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4)
        osc.start()
        osc.stop(audioCtx.currentTime + 0.4)
      }
    } catch (err) {
      console.warn('Audio synthesis failed:', err)
    }
  }

  // Auto-scroll chat inside container to bottom (prevents browser viewport scroll shifts)
  const isFirstScrollRef = useRef(true)
  useEffect(() => {
    const scroll = () => {
      const container = chatContainerRef.current
      if (!container) return
      if (isFirstScrollRef.current) {
        container.scrollTop = container.scrollHeight
        isFirstScrollRef.current = false
      } else {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth'
        })
      }
    }

    if (isPrependingEarlierRef.current) return
    // Scroll immediately and after a short paint delay to handle DOM rendering correctly
    scroll()
    const timer = setTimeout(scroll, 100)
    return () => clearTimeout(timer)
  }, [messages, chatTab])

  const [isLoadingEarlierMessages, setIsLoadingEarlierMessages] = useState(false)
  const [hasMoreEarlierMessages, setHasMoreEarlierMessages] = useState((initialDetails?.messages?.length || 0) >= 50)
  const isPrependingEarlierRef = useRef(false)
  const messagesRef = useRef(messages)
  messagesRef.current = messages

  const handleLoadEarlierMessages = async () => {
    if (messages.length === 0 || isLoadingEarlierMessages) return
    const oldestMsg = messages[0]
    if (!oldestMsg?.created_at) return

    const container = chatContainerRef.current
    const prevScrollHeight = container ? container.scrollHeight : 0

    setIsLoadingEarlierMessages(true)
    isPrependingEarlierRef.current = true

    try {
      const res = await getEarlierRoomMessages(roomId, oldestMsg.created_at, 50)
      if (res.messages && res.messages.length > 0) {
        setMessages((prev: any[]) => {
          const existingIds = new Set(prev.map(m => m.id))
          const newEarlier = res.messages.filter((m: any) => !existingIds.has(m.id))
          return [...newEarlier, ...prev]
        })
        if (res.reactions && res.reactions.length > 0) {
          setMessageReactions((prev: any[]) => {
            const existingIds = new Set(prev.map(r => r.id))
            const newReactions = res.reactions.filter((r: any) => !existingIds.has(r.id))
            return [...prev, ...newReactions]
          })
        }
        if (res.messages.length < 50) {
          setHasMoreEarlierMessages(false)
        }
        // Preserve scroll position relative to newly prepended items
        requestAnimationFrame(() => {
          if (container) {
            const newScrollHeight = container.scrollHeight
            container.scrollTop = newScrollHeight - prevScrollHeight
          }
          isPrependingEarlierRef.current = false
        })
      } else {
        setHasMoreEarlierMessages(false)
        isPrependingEarlierRef.current = false
      }
    } catch (err) {
      console.error('Failed to load earlier messages:', err)
      isPrependingEarlierRef.current = false
    } finally {
      setIsLoadingEarlierMessages(false)
    }
  }

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget
    // Show button if user has scrolled up by more than 200px from the bottom
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 200
    setShowScrollButton(!isNearBottom)
  }

  const handleScrollToBottom = () => {
    const container = chatContainerRef.current
    if (container) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth'
      })
    }
  }

  // Close suggestions on outside click
  useEffect(() => {
    const handleOutsideClick = () => {
      setShowSuggestions(false)
    }
    document.addEventListener('click', handleOutsideClick)
    return () => {
      document.removeEventListener('click', handleOutsideClick)
    }
  }, [])

  // --- STUDY TRACKER STOPWATCH ---
  useEffect(() => {
    const studyTimer = setInterval(() => {
      setStudySecondsElapsed(prev => {
        const nextVal = prev + 1
        // Auto-save/egress study time to database every 3 minutes (180 seconds)
        if (nextVal > 0 && nextVal % 180 === 0) {
          const delta = nextVal - (nextVal - 180)
          updateStudyTime(roomId, delta).then(res => {
            if (res.success) {
              // Soft refresh members data
              getRoomDetails(roomId).then(d => setMembers(d.members))
            }
          })
        }
        return nextVal
      })
    }, 1000)

    // Unmount or window blur: send final study time session delta
    return () => {
      clearInterval(studyTimer)
      const now = Date.now()
      const deltaSec = Math.floor((now - lastEgressTimeRef.current) / 1000)
      if (deltaSec > 5) {
        updateStudyTime(roomId, deltaSec)
      }
    }
  }, [roomId])

  // --- FOCUS MODE POMODORO DECREMENTER ---
  useEffect(() => {
    if (isFocusing && currentMember?.focus_timer_ends_at) {
      const endsAt = new Date(currentMember.focus_timer_ends_at).getTime()
      
      const updateTimer = () => {
        const remaining = Math.max(0, Math.floor((endsAt - Date.now()) / 1000))
        setFocusTimerRemaining(remaining)
        
        if (remaining <= 0) {
          setIsFocusing(false)
          setFocusStatus(roomId, false)
          playSystemSound('focus-end')
          toast.success('Your focus session has finished! Welcome back to normal mode.')
          clearInterval(intervalId)
        }
      }
      
      updateTimer()
      const intervalId = setInterval(updateTimer, 1000)
      return () => clearInterval(intervalId)
    } else {
      setFocusTimerRemaining(0)
    }
  }, [isFocusing, currentMember])

  // --- REAL-TIME SUBSCRIPTIONS ---
  useEffect(() => {
    const supabase = createClient()

    // Unified Single Channel for Room Live Interactions (reduces 9 channels to 1)
    const roomChannel = supabase.channel(`room-live-${roomId}`, {
      config: {
        broadcast: { self: false }
      }
    })

    roomChannel
      // 0. Typing indicator
      .on('broadcast', { event: 'typing' }, (payload: any) => {
        const { userId, username, isTyping } = payload.payload
        setTypingUsers((prev) => {
          if (isTyping) {
            if (prev.some(u => u.userId === userId)) return prev
            return [...prev, { userId, username }]
          } else {
            return prev.filter(u => u.userId !== userId)
          }
        })
      })
      // 1. Messages and Message Reactions
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'study_room_messages', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          const senderId = payload.new.user_id
          const sender = membersRef.current.find((m: any) => m.user?.auth_id === senderId)
          const username = sender?.user?.username || 'Anonymous Student'
          const profile_image = sender?.user?.profile_image || null

          const newMsg = {
            id: payload.new.id,
            content: decryptSpaceText(payload.new.content, roomId),
            is_question: payload.new.is_question,
            created_at: payload.new.created_at,
            user_id: senderId,
            user: { username, profile_image }
          }

          setMessages((prev: any[]) => {
            if (prev.some((m: any) => m.id === newMsg.id)) return prev
            const filtered = prev.filter((m: any) => {
              if (String(m.id).startsWith('optimistic-') && m.content === newMsg.content && m.user_id === newMsg.user_id) {
                return false
              }
              const tempQuizMatch = String(m.id).startsWith('optimistic-') && m.content.match(/^\[QUIZ:optimistic-quiz-[\w-]+\] (.*)/)
              const newQuizMatch = newMsg.content.match(/^\[QUIZ:([\w-]+)\] (.*)/)
              if (tempQuizMatch && newQuizMatch && tempQuizMatch[1] === newQuizMatch[1]) {
                return false
              }
              return true
            })
            if (!isFocusingRef.current && senderId !== currentUserId) {
              playSystemSound('message')
            }
            return [...filtered, newMsg]
          })
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'study_room_message_reactions' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const newReaction = payload.new
            const isTargetMessageInRoom = messagesRef.current?.some((m: any) => m.id === newReaction.message_id)
            if (!isTargetMessageInRoom) return

            setMessageReactions((prev: any[]) => {
              if (prev.some(r => r.message_id === newReaction.message_id && r.user_id === newReaction.user_id && r.emoji === newReaction.emoji)) return prev
              return [...prev, newReaction]
            })
          } else if (payload.eventType === 'DELETE') {
            const oldReaction = payload.old
            setMessageReactions((prev: any[]) => {
              return prev.filter(r => !(r.message_id === oldReaction.message_id && r.user_id === oldReaction.user_id && r.emoji === oldReaction.emoji))
            })
          }
        }
      )
      // 2. Scratchpad update
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'study_rooms', filter: `id=eq.${roomId}` },
        (payload: any) => {
          if (!isEditingRef.current) {
            const newContent = payload.new.scratchpad_content || ''
            setScratchpad(newContent)
            lastSavedContentRef.current = newContent
            setHasUnsavedChanges(false)
          }
        }
      )
      // 3. Member changes (focus, streaks, time tracking)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'study_room_members', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          if (payload.eventType === 'UPDATE') {
            const updated = payload.new
            setMembers((prev: any[]) => {
              return prev.map(m => {
                if (m.user?.auth_id === updated.user_id) {
                  return {
                    ...m,
                    total_study_time: updated.total_study_time,
                    current_streak: updated.current_streak,
                    longest_streak: updated.longest_streak,
                    last_active_at: updated.last_active_at,
                    last_study_date: updated.last_study_date,
                    weekly_study_time: updated.weekly_study_time,
                    is_focusing: updated.is_focusing,
                    focus_timer_ends_at: updated.focus_timer_ends_at,
                    status: updated.status,
                    role: updated.role
                  }
                }
                return m
              })
            })
          } else {
            getRoomMembers(roomId).then(members => setMembers(members))
          }
        }
      )
      // 4. Polls & Votes
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'study_room_polls', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          const newPoll = {
            ...payload.new,
            question: decryptSpaceText(payload.new.question, roomId),
            options: decryptSpaceArray(payload.new.options || [], roomId),
            votes: []
          }
          setPolls((prev: any[]) => {
            const filtered = prev.filter(p => !(String(p.id).startsWith('optimistic-') && p.question === newPoll.question))
            if (filtered.some(p => p.id === newPoll.id)) return filtered
            return [newPoll, ...filtered]
          })
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'study_room_polls', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          const updatedPoll = payload.new
          setPolls((prev: any[]) => {
            return prev.map(p => {
              if (p.id === updatedPoll.id) {
                return {
                  ...p,
                  question: decryptSpaceText(updatedPoll.question, roomId),
                  options: decryptSpaceArray(updatedPoll.options || [], roomId),
                  is_multiple_choice: updatedPoll.is_multiple_choice,
                  is_pinned: updatedPoll.is_pinned
                }
              }
              return p
            })
          })
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'study_room_polls', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          const deletedPoll = payload.old
          setPolls((prev: any[]) => prev.filter(p => p.id !== deletedPoll.id))
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'study_room_poll_votes' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const newVote = payload.new
            setPolls((prev: any[]) => {
              return prev.map(p => {
                if (p.id === newVote.poll_id) {
                  const votes = p.votes || []
                  if (votes.some((v: any) => v.user_id === newVote.user_id)) return p
                  return {
                    ...p,
                    votes: [...votes, newVote]
                  }
                }
                return p
              })
            })
          } else if (payload.eventType === 'UPDATE') {
            const updatedVote = payload.new
            setPolls((prev: any[]) => {
              return prev.map(p => {
                if (p.id === updatedVote.poll_id) {
                  const votes = p.votes || []
                  return {
                    ...p,
                    votes: votes.map((v: any) => v.user_id === updatedVote.user_id ? updatedVote : v)
                  }
                }
                return p
              })
            })
          } else if (payload.eventType === 'DELETE') {
            const deletedVote = payload.old
            setPolls((prev: any[]) => {
              return prev.map(p => {
                if (p.id === deletedVote.poll_id) {
                  const votes = p.votes || []
                  return {
                    ...p,
                    votes: votes.filter((v: any) => v.user_id !== deletedVote.user_id)
                  }
                }
                return p
              })
            })
          }
        }
      )
      // 5. Daily Challenges
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'study_room_daily_challenges', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          const newChallenge = {
            ...payload.new,
            progress: []
          }
          setDailyChallenges((prev: any[]) => {
            const filtered = prev.filter(c => !(String(c.id).startsWith('optimistic-') && c.title === newChallenge.title))
            if (filtered.some(c => c.id === newChallenge.id)) return filtered
            return [newChallenge, ...filtered]
          })
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'study_room_daily_challenges', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          const deletedChallenge = payload.old
          setDailyChallenges((prev: any[]) => prev.filter(c => c.id !== deletedChallenge.id))
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'study_room_challenge_progress' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const newProgress = payload.new
            setDailyChallenges((prev: any[]) => {
              return prev.map(c => {
                if (c.id === newProgress.challenge_id) {
                  const progressList = c.progress || []
                  if (progressList.some((p: any) => p.user_id === newProgress.user_id)) return c
                  return {
                    ...c,
                    progress: [...progressList, newProgress]
                  }
                }
                return c
              })
            })
          } else if (payload.eventType === 'UPDATE') {
            const updatedProgress = payload.new
            setDailyChallenges((prev: any[]) => {
              return prev.map(c => {
                if (c.id === updatedProgress.challenge_id) {
                  const progressList = c.progress || []
                  return {
                    ...c,
                    progress: progressList.map((p: any) => p.user_id === updatedProgress.user_id ? updatedProgress : p)
                  }
                }
                return c
              })
            })
          }
        }
      )
      // 6. Quizzes
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'study_room_quizzes', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          const newQuiz = {
            ...payload.new,
            question: decryptSpaceText(payload.new.question, roomId),
            options: decryptSpaceArray(payload.new.options || [], roomId),
            correct_answer: decryptSpaceText(payload.new.correct_answer, roomId),
            answers: []
          }
          setChatQuizzes((prev: any[]) => {
            const filtered = prev.filter(q => !String(q.id).startsWith('optimistic-'))
            if (filtered.some((q: any) => q.id === newQuiz.id)) return filtered
            return [newQuiz, ...filtered]
          })
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'study_room_quiz_answers' },
        (payload: any) => {
          const newAnswer = payload.new
          setChatQuizzes((prev: any[]) => {
            return prev.map((q: any) => {
              if (q.id === newAnswer.quiz_id) {
                const existingAnswers = q.answers || []
                if (existingAnswers.some((a: any) => a.user_id === newAnswer.user_id)) return q
                return {
                  ...q,
                  answers: [...existingAnswers, newAnswer]
                }
              }
              return q
            })
          })
        }
      )
      // 7. Resources
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'study_room_resources', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          const newResource = payload.new
          setResources((prev: any[]) => {
            if (prev.some(r => r.id === newResource.id)) return prev
            return [newResource, ...prev]
          })
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'study_room_resources', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          const deletedResource = payload.old
          setResources((prev: any[]) => prev.filter(r => r.id !== deletedResource.id))
        }
      )
      // 8. Quiz Challenges / Battles
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'study_room_challenges', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          getRoomChallenges(roomId).then(challenges => setChallenges(challenges))
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'study_room_challenges', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          getRoomChallenges(roomId).then(challenges => setChallenges(challenges))
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'study_room_challenges', filter: `room_id=eq.${roomId}` },
        (payload: any) => {
          const deleted = payload.old
          setChallenges((prev: any[]) => prev.filter(c => c.id !== deleted.id))
        }
      )
      // 9. Real-time Presence tracking (Studying Now)
      .on('presence', { event: 'sync' }, () => {
        try {
          const presenceState = roomChannel.presenceState()
          const users: any[] = []
          Object.values(presenceState).forEach((presences: any) => {
            presences.forEach((p: any) => {
              if (p.userId && !users.some(u => u.userId === p.userId)) {
                users.push(p)
              }
            })
          })
          setOnlineUsers(users)
        } catch (e) {
          console.warn('Presence sync failed:', e)
        }
      })

    subscribeRealtimeSafely('study-space-room', () =>
      roomChannel.subscribe(async (status: any) => {
        if (status === 'SUBSCRIBED') {
          try {
            await roomChannel.track({
              userId: currentUserId,
              username: currentMember?.user?.username || 'Student',
              profileImage: currentMember?.user?.profile_image || null,
              onlineAt: new Date().toISOString()
            })
          } catch (e) {
            console.warn('Presence track error:', e)
          }
        }
      })
    )

    typingChannelRef.current = roomChannel

    return () => {
      void supabase.removeChannel(roomChannel)
      typingChannelRef.current = null
    }
  }, [roomId])

  // --- ACTIONS HANDLERS ---
  
  const handleApprove = async (userId: string) => {
    if (!userId || userId === 'undefined') {
      toast.error('Invalid user ID')
      return
    }
    try {
      const res = await approveMember(roomId, userId)
      if (res.success) {
        toast.success('Member approved successfully!')
        setMembers((prev: any[]) => prev.map((m: any) => 
          (m.user?.auth_id === userId || m.user_id === userId) ? { ...m, status: 'approved' } : m
        ))
      } else {
        toast.error(res.error || 'Failed to approve member')
      }
    } catch (err) {
      toast.error('An error occurred.')
    }
  }

  const handleReject = async (userId: string) => {
    if (!userId || userId === 'undefined') {
      toast.error('Invalid user ID')
      return
    }
    try {
      const res = await rejectMember(roomId, userId)
      if (res.success) {
        toast.success('Member request rejected.')
        setMembers((prev: any[]) => prev.filter((m: any) => 
          m.user?.auth_id !== userId && m.user_id !== userId
        ))
      } else {
        toast.error(res.error || 'Failed to reject request')
      }
    } catch (err) {
      toast.error('An error occurred.')
    }
  }

  const handleRemoveMember = async (userId: string) => {
    if (!userId || userId === 'undefined') {
      toast.error('Invalid user ID')
      return
    }
    setIsPending(true)
    try {
      const res = await removeMember(roomId, userId)
      if (res.success) {
        toast.success('Member removed successfully.')
        setMembers((prev: any[]) => prev.filter((m: any) => 
          m.user?.auth_id !== userId && m.user_id !== userId
        ))
      } else {
        toast.error(res.error || 'Failed to remove member')
      }
    } catch (err) {
      toast.error('An error occurred.')
    } finally {
      setIsPending(false)
      setShowRemoveDialog(false)
      setPendingActionUser(null)
    }
  }

  const handleToggleRole = async (userId: string, newRole: 'admin' | 'member') => {
    if (!userId || userId === 'undefined') {
      toast.error('Invalid user ID')
      return
    }
    setIsPending(true)
    try {
      const res = await toggleMemberRole(roomId, userId, newRole)
      if (res.success) {
        toast.success(newRole === 'admin' ? 'Member promoted to Admin!' : 'Admin demoted to Member.')
        setMembers((prev: any[]) => prev.map((m: any) => 
          (m.user?.auth_id === userId || m.user_id === userId) ? { ...m, role: newRole } : m
        ))
      } else {
        toast.error(res.error || 'Failed to update role')
      }
    } catch (err) {
      toast.error('An error occurred.')
    } finally {
      setIsPending(false)
      setShowPromoteDialog(false)
      setPendingActionUser(null)
    }
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!settingsName.trim()) {
      toast.error('Space name is required')
      return
    }
    setIsSavingSettings(true)
    try {
      const res = await updateRoomSettings(
        roomId, 
        settingsName, 
        settingsDesc, 
        settingsVisibility, 
        settingsJoinApproval,
        settingsOnlyAdminsChat
      )
      if (res.success) {
        toast.success('Space settings updated successfully!')
        setRoom((prev: any) => ({
          ...prev,
          name: settingsName,
          description: settingsDesc,
          visibility: settingsVisibility,
          join_approval: settingsJoinApproval,
          only_admins_can_send_messages: settingsOnlyAdminsChat
        }))
      } else {
        toast.error(res.error || 'Failed to update settings')
      }
    } catch (err) {
      toast.error('An error occurred.')
    } finally {
      setIsSavingSettings(false)
    }
  }

  const handleDeleteRoom = async () => {
    setIsPending(true)
    try {
      const res = await deleteStudyRoom(roomId)
      if (res.success) {
        toast.success('Study space deleted successfully!')
        router.push('/study-spaces')
      } else {
        toast.error(res.error || 'Failed to delete space')
      }
    } catch (err) {
      toast.error('An error occurred.')
    } finally {
      setIsPending(false)
      setShowDeleteDialog(false)
      setConfirmDeleteText('')
    }
  }

  // --- SAVE SCRATCHPAD CONTENT ---
  const saveScratchpadContent = async (val: string) => {
    if (val === lastSavedContentRef.current) {
      setHasUnsavedChanges(false)
      return
    }
    setIsSaving(true)
    try {
      const res = await updateScratchpad(roomId, val)
      if (res.success) {
        lastSavedContentRef.current = val
        setHasUnsavedChanges(false)
      } else {
        toast.error('Failed to auto-save notes.')
      }
    } catch (err) {
      console.error('Failed to sync notes:', err)
    } finally {
      setIsSaving(false)
    }
  }

  const handleScratchpadChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value
    setScratchpad(val)
    isEditingRef.current = true
    setHasUnsavedChanges(val !== lastSavedContentRef.current)

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
    }
    typingTimeoutRef.current = setTimeout(() => {
      isEditingRef.current = false
    }, 3000)
  }

  // --- CHAT MESSAGE HANDLING ---
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!chatInput.trim()) return

    let messageContent = chatInput
    if (replyingTo) {
      const cleanSnippet = replyingTo.content.replace(/^\[REPLY:[^\]]+\]\s*/, '').slice(0, 60).replace(/\n/g, ' ')
      messageContent = `[REPLY:${replyingTo.id}:${replyingTo.username}:${cleanSnippet}] ${chatInput}`
      setReplyingTo(null)
    }

    const isQuestion = isQuestionInput
    
    setShowSuggestions(false)
    setChatInput('')
    setIsQuestionInput(false)

    // Clear typing status immediately
    if (isTypingSentRef.current) {
      broadcastTyping(false)
    }
    if (typingBroadcastTimeoutRef.current) {
      clearTimeout(typingBroadcastTimeoutRef.current)
    }

    // Force immediate scroll to bottom
    setTimeout(() => {
      handleScrollToBottom()
    }, 50)

    // Optimistic insert
    const optimisticMsgId = 'optimistic-' + Math.random().toString()
    const optimisticMsg = {
      id: optimisticMsgId,
      content: messageContent,
      is_question: isQuestion,
      created_at: new Date().toISOString(),
      user_id: currentUserId,
      user: {
        username: currentMember?.user?.username || 'You',
        profile_image: currentMember?.user?.profile_image || null
      }
    }
    setMessages((prev: any) => [...prev, optimisticMsg])

    const res = await sendRoomMessage(roomId, messageContent, isQuestion)
    if (!res.success) {
      toast.error('Failed to send message.')
      setMessages((prev: any[]) => prev.filter(m => m.id !== optimisticMsgId))
    }
  }

  // --- CHAT REACTION HANDLERS ---
  const handleMessageReaction = async (messageId: string, emoji: string) => {
    // Optimistic reaction toggle
    const existing = messageReactions.find(r => r.message_id === messageId && r.user_id === currentUserId && r.emoji === emoji)
    if (existing) {
      setMessageReactions((prev: any[]) => prev.filter(r => !(r.message_id === messageId && r.user_id === currentUserId && r.emoji === emoji)))
    } else {
      const tempReaction = { message_id: messageId, user_id: currentUserId, emoji }
      setMessageReactions((prev: any[]) => [...prev, tempReaction])
    }

    const res = await toggleMessageReaction(messageId, emoji)
    if (!res.success) {
      toast.error('Failed to update reaction.')
      // Revert optimistic changes
      if (existing) {
        setMessageReactions((prev: any[]) => [...prev, existing])
      } else {
        setMessageReactions((prev: any[]) => prev.filter(r => !(r.message_id === messageId && r.user_id === currentUserId && r.emoji === emoji)))
      }
    }
  }

  // --- FOCUS MODE TOGGLE ---
  const handleToggleFocusMode = async () => {
    const nextFocusState = !isFocusing
    const res = await setFocusStatus(roomId, nextFocusState, nextFocusState ? focusTimerDuration : undefined)
    if (res.success) {
      setIsFocusing(nextFocusState)
      toast.success(nextFocusState ? `Focus Mode activated! Timer set for ${focusTimerDuration}m.` : 'Focus Mode deactivated.')
      playSystemSound('success')
    } else {
      toast.error(res.error || 'Failed to update focus status')
    }
  }

  // --- POLL CREATOR ---
  const handleCreatePoll = async () => {
    if (!pollQuestion.trim()) {
      toast.error('Poll question is required')
      return
    }
    const validOptions = pollOptions.filter(o => o.trim() !== '')
    if (validOptions.length < 2) {
      toast.error('Please specify at least 2 choices')
      return
    }

    const questionText = pollQuestion
    const optionsText = validOptions
    const isMulti = pollMultiChoice

    setPollQuestion('')
    setPollOptions(['', ''])
    setPollMultiChoice(false)
    setOpenPollCreator(false)

    // Optimistic insert
    const tempPollId = 'optimistic-poll-' + Math.random().toString()
    const optimisticPoll = {
      id: tempPollId,
      room_id: roomId,
      question: questionText,
      options: optionsText,
      is_multiple_choice: isMulti,
      is_pinned: false,
      created_by: currentUserId,
      created_at: new Date().toISOString(),
      votes: []
    }
    setPolls((prev: any[]) => [optimisticPoll, ...prev])

    const res = await createRoomPoll(roomId, questionText, optionsText, isMulti)
    if (!res.success) {
      toast.error(res.error || 'Failed to create poll')
      setPolls((prev: any[]) => prev.filter(p => p.id !== tempPollId))
    }
  }

  const handleVoteOnPoll = async (pollId: string, optionIndex: number) => {
    const poll = polls.find(p => p.id === pollId)
    if (!poll) return

    const myVoteRow = poll.votes?.find((v: any) => v.user_id === currentUserId)
    let selected: number[] = []

    if (poll.is_multiple_choice) {
      const prev = myVoteRow?.selected_options || []
      if (prev.includes(optionIndex)) {
        selected = prev.filter((o: number) => o !== optionIndex)
      } else {
        selected = [...prev, optionIndex]
      }
    } else {
      selected = [optionIndex]
    }

    // Optimistically update poll votes
    setPolls((prev: any[]) => {
      return prev.map(p => {
        if (p.id === pollId) {
          const votes = p.votes || []
          const existingVote = votes.find((v: any) => v.user_id === currentUserId)
          let nextVotes
          if (existingVote) {
            nextVotes = votes.map((v: any) => v.user_id === currentUserId ? { ...v, selected_options: selected } : v)
          } else {
            nextVotes = [...votes, { poll_id: pollId, user_id: currentUserId, selected_options: selected }]
          }
          return {
            ...p,
            votes: nextVotes
          }
        }
        return p
      })
    })

    const res = await voteOnPoll(pollId, selected)
    if (!res.success) {
      toast.error(res.error || 'Failed to submit vote')
      // Restore previous votes from backend
      getRoomDetails(roomId).then(d => setPolls(d.polls))
    }
  }

  const handleTogglePinPoll = async (pollId: string, isPinned: boolean) => {
    // Optimistically toggle pin
    setPolls((prev: any[]) => {
      return prev.map(p => {
        if (p.id === pollId) {
          return { ...p, is_pinned: !isPinned }
        }
        return p
      })
    })

    const res = await togglePinPoll(pollId, !isPinned)
    if (res.success) {
      toast.success(!isPinned ? 'Poll pinned to top!' : 'Poll unpinned.')
    } else {
      toast.error(res.error || 'Failed to toggle pin')
      // Revert pin
      setPolls((prev: any[]) => {
        return prev.map(p => {
          if (p.id === pollId) {
            return { ...p, is_pinned: isPinned }
          }
          return p
        })
      })
    }
  }

  // --- DAILY CHALLENGE PROGRESS ---
  const handleCreateDailyChallenge = async () => {
    if (!dcTitle.trim()) {
      toast.error('Challenge title is required')
      return
    }

    const titleText = dcTitle
    const descText = dcDesc
    const xpVal = dcXp

    setDcTitle('')
    setDcDesc('')
    setDcXp(100)
    setOpenDcCreator(false)

    // Optimistic insert
    const tempChallengeId = 'optimistic-challenge-' + Math.random().toString()
    const optimisticChallenge = {
      id: tempChallengeId,
      room_id: roomId,
      title: titleText,
      description: descText,
      xp_reward: xpVal,
      challenge_date: new Date().toISOString().split('T')[0],
      created_at: new Date().toISOString(),
      progress: []
    }
    setDailyChallenges((prev: any[]) => [optimisticChallenge, ...prev])

    const res = await createDailyChallenge(roomId, titleText, descText, xpVal)
    if (!res.success) {
      toast.error(res.error || 'Failed to create challenge')
      setDailyChallenges((prev: any[]) => prev.filter(c => c.id !== tempChallengeId))
    }
  }

  const [expandedStandings, setExpandedStandings] = useState<Record<string, boolean>>({})

  const toggleExpandStandings = (challengeId: string) => {
    setExpandedStandings(prev => ({
      ...prev,
      [challengeId]: !prev[challengeId]
    }))
  }

  const handleUpdateTaskMilestone = async (challengeId: string, progressVal: number) => {
    const safeProgress = Math.min(100, Math.max(0, progressVal))
    const isNowCompleted = safeProgress >= 100

    // Optimistic progress update
    setDailyChallenges((prev: any[]) => {
      return prev.map(c => {
        if (c.id === challengeId) {
          const progressList = c.progress || []
          const myProg = progressList.find((p: any) => p.user_id === currentUserId)
          let nextProgList
          if (myProg) {
            nextProgList = progressList.map((p: any) => p.user_id === currentUserId ? { ...p, progress: safeProgress, is_completed: isNowCompleted } : p)
          } else {
            nextProgList = [...progressList, { challenge_id: challengeId, user_id: currentUserId, progress: safeProgress, is_completed: isNowCompleted }]
          }
          return { ...c, progress: nextProgList }
        }
        return c
      })
    })

    const res = await updateDailyChallengeProgress(challengeId, safeProgress)
    if (res.success) {
      if (isNowCompleted) {
        toast.success('🎉 Task fully achieved! Reward claimed!')
        playSystemSound('success')
      } else {
        toast.success(`Progress updated to ${safeProgress}%`)
      }
    } else {
      toast.error(res.error || 'Failed to update progress')
      getRoomTasks(roomId).then(d => setDailyChallenges(d))
    }
  }

  const handleClaimTaskReward = async (challenge: any) => {
    await handleUpdateTaskMilestone(challenge.id, 100)
  }

  const handleAutoSyncPomodoro = async (challenge: any) => {
    const currentProg = challenge.progress?.find((p: any) => p.user_id === currentUserId)?.progress || 0
    const nextProg = Math.min(100, currentProg + 25)
    await handleUpdateTaskMilestone(challenge.id, nextProg)
    toast.success(`⚡ Synced Pomodoro focus session! +25% progress`)
  }

  const handleAutoSyncBattle = async (challenge: any) => {
    const hasSolvedBattle = challenges.some((c: any) => c.standings?.some((s: any) => s.userId === currentUserId))
    if (hasSolvedBattle) {
      await handleUpdateTaskMilestone(challenge.id, 100)
      toast.success(`⚔️ Quiz Battle verified! Task completed at 100%`)
    } else {
      toast.info(`Complete any Quiz Battle in this room to auto-verify this task!`)
    }
  }

  // --- CHAT QUIZ SUBMISSION ---
  const handleCreateChatQuiz = async () => {
    if (!quizQuestion.trim() || !quizAnswer.trim()) {
      toast.error('Question and correct answer are required')
      return
    }
    const validOptions = quizOptions.filter(o => o.trim() !== '')
    if (validOptions.length < 2) {
      toast.error('Please specify at least 2 choices')
      return
    }

    const questionText = quizQuestion
    const optionsText = validOptions
    const answerText = quizAnswer

    setQuizQuestion('')
    setQuizOptions(['', '', '', ''])
    setQuizAnswer('')
    setOpenQuizCreator(false)

    // Optimistic insert quiz and matching reference message
    const tempQuizId = 'optimistic-quiz-' + Math.random().toString()
    const tempMsgId = 'optimistic-msg-' + Math.random().toString()

    const optimisticQuiz = {
      id: tempQuizId,
      room_id: roomId,
      created_by: currentUserId,
      question: questionText,
      options: optionsText,
      correct_answer: answerText,
      countdown_seconds: null,
      ends_at: null,
      answers: []
    }
    setChatQuizzes((prev: any[]) => [optimisticQuiz, ...prev])

    const optimisticMsg = {
      id: tempMsgId,
      content: `[QUIZ:${tempQuizId}] ${questionText}`,
      is_question: false,
      created_at: new Date().toISOString(),
      user_id: currentUserId,
      user: {
        username: currentMember?.user?.username || 'You',
        profile_image: currentMember?.user?.profile_image || null
      }
    }
    setMessages((prev: any) => [...prev, optimisticMsg])

    const res = await createChatQuiz(roomId, questionText, optionsText, answerText)
    if (!res.success) {
      toast.error(res.error || 'Failed to create quiz')
      setChatQuizzes((prev: any[]) => prev.filter(q => q.id !== tempQuizId))
      setMessages((prev: any[]) => prev.filter(m => m.id !== tempMsgId))
    }
  }

  const handleSubmitQuizAnswer = async (quizId: string, choiceText: string) => {
    // Optimistic answer
    setChatQuizzes((prev: any[]) => {
      return prev.map(q => {
        if (q.id === quizId) {
          const answers = q.answers || []
          if (answers.some((a: any) => a.user_id === currentUserId)) return q
          const optimisticAnswer = {
            quiz_id: quizId,
            user_id: currentUserId,
            answer: choiceText,
            is_correct: choiceText === q.correct_answer,
            score: choiceText === q.correct_answer ? 10 : 0,
            submitted_at: new Date().toISOString()
          }
          return {
            ...q,
            answers: [...answers, optimisticAnswer]
          }
        }
        return q
      })
    })

    const q = chatQuizzes.find(x => x.id === quizId)
    const isCorrect = q ? choiceText === q.correct_answer : false
    if (isCorrect) {
      toast.success('Correct! +10 Coins added!')
      playSystemSound('success')
    } else {
      toast.error('Incorrect answer! Keep studying!')
    }

    const res = await submitQuizAnswer(quizId, choiceText)
    if (!res.success) {
      toast.error(res.error || 'Failed to submit answer')
      // Revert optimistic answer
      setChatQuizzes((prev: any[]) => {
        return prev.map(q => {
          if (q.id === quizId) {
            const answers = q.answers || []
            return {
              ...q,
              answers: answers.filter((a: any) => a.user_id !== currentUserId)
            }
          }
          return q
        })
      })
    }
  }

  // --- LEAVE SPACE ---
  const performLeave = async () => {
    setIsPending(true)
    try {
      const res = await leaveStudyRoom(roomId)
      if (res.success) {
        toast.success('Left the study space.')
        router.push('/study-spaces')
      } else {
        toast.error(res.error || 'Failed to leave space')
      }
    } catch (err) {
      toast.error('An error occurred while leaving space.')
    } finally {
      setIsPending(false)
      setShowLeaveDialog(false)
      setConfirmLeave(false)
    }
  }

  // --- QUIZ CHALLENGE BATTLE ---
  const handleLaunchChallenge = async () => {
    if (availableQuizzes.length === 0) {
      toast.error('No quizzes are available for this space right now.')
      return
    }
    if (!selectedQuizCode) {
      toast.error('Please select a quiz')
      return
    }
    setIsPending(true)
    try {
      const res = await startQuizChallenge(roomId, selectedQuizCode)
      if (res.success) {
        toast.success('Live Quiz Battle started!')
        setOpenChallenge(false)
        setSelectedQuizCode('')
      } else {
        toast.error(res.error || 'Failed to start challenge')
      }
    } catch (err) {
      toast.error('An error occurred while launching challenge.')
    } finally {
      setIsPending(false)
    }
  }

  // --- RESOURCE REMOVING ---
  const handleRemoveResource = async (resourceId: string) => {
    const res = await removeRoomResource(roomId, resourceId)
    if (res.success) {
      toast.success('Resource detached successfully.')
    } else {
      toast.error(res.error || 'Failed to detach resource')
    }
  }

  // --- LEADERBOARD COMPUTATION ---
  const leaderboardMembers = useMemo(() => {
    return [...members]
      .filter((m: any) => m.status === 'approved')
      .sort((a, b) => (b.total_study_time || 0) - (a.total_study_time || 0))
  }, [members])

  // --- MESSAGES FILTERING ---
  // --- MESSAGES FILTERING ---
  const displayedMessages = useMemo(() => {
    let list = messages
    if (chatTab === 'questions') {
      list = list.filter((m: any) => m.is_question)
    }
    if (chatSearchQuery.trim()) {
      const q = chatSearchQuery.toLowerCase()
      list = list.filter((m: any) => 
        (m.content || '').toLowerCase().includes(q) ||
        (m.user?.username || '').toLowerCase().includes(q)
      )
    }
    return list
  }, [messages, chatTab, chatSearchQuery])

  // --- PREVENT EXPIRING CHAT QUIZZES COUNTDOWN RENDER ---
  const isQuizExpired = (quiz: any) => {
    return false
  }

  if (!mounted) {
    return <div className="min-h-screen bg-background" />
  }

  return (
    <div className="space-y-6">
      
      {/* 1. Header with Stats, Live Presence & Focus Mode */}
      <div className="ss-mesh-hero relative overflow-hidden rounded-3xl border border-border/70 p-4 sm:p-5 bg-gradient-to-br from-primary/5 via-secondary/5 to-card backdrop-blur-md space-y-3.5">
        <div className="absolute -top-24 right-0 h-64 w-64 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
        
        {/* Top Row: Space Details (Left) + Actions Toolbar (Right) */}
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Button 
              variant="outline" 
              size="icon" 
              onClick={() => router.push('/study-spaces')}
              className="border-border/80 hover:bg-muted cursor-pointer shrink-0 h-9 w-9 rounded-xl transition-transform active:scale-95"
              title="Back to Study Spaces"
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-foreground truncate">{room.name}</h1>
                <Badge variant="outline" className="text-[10px] py-0 h-5 border-primary/20 bg-primary/5 text-primary font-bold shrink-0">
                  Level {room.level_num}
                </Badge>
                <Badge variant="outline" className={`text-[10px] py-0 h-5 font-bold shrink-0 ${
                  room.visibility === 'private' ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-500' : 'border-blue-500/30 bg-blue-500/10 text-blue-400'
                }`}>
                  {room.visibility === 'private' ? 'Private' : 'Public'}
                </Badge>
              </div>
              {room.description && (
                <p className="text-xs text-muted-foreground mt-0.5 font-medium truncate max-w-lg">{room.description}</p>
              )}
            </div>
          </div>
          
          {/* Actions & Controls Toolbar */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {/* Desktop View Layout Switcher with Smooth Sliding Spring Pill */}
            <div className="hidden xl:flex items-center p-0.5 bg-muted/60 rounded-xl border border-border/80 relative">
              {[
                { id: 'split', label: 'Split', icon: Columns },
                { id: 'workspace', label: 'Workspace', icon: BookOpen },
                { id: 'chat', label: 'Discussion', icon: MessageSquare },
              ].map((item) => {
                const Icon = item.icon
                const isActive = viewLayout === item.id
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => {
                      setViewLayout(item.id as any)
                      playSystemSound('click')
                    }}
                    className={cn(
                      "relative h-7 px-3 text-xs font-bold rounded-lg cursor-pointer transition-colors flex items-center gap-1.5 z-10 select-none",
                      isActive ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                    title={`Switch to ${item.label} view`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="activeLayoutPill"
                        className="absolute inset-0 bg-primary rounded-lg shadow-md shadow-primary/25 -z-10"
                        transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      />
                    )}
                    <motion.div
                      animate={{ scale: isActive ? 1.15 : 1 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </motion.div>
                    <span>{item.label}</span>
                  </motion.button>
                )
              })}
            </div>

            <div className="hidden xl:block h-4 w-px bg-border/40 mx-0.5" />

            {/* Focus Mode Trigger */}
            <Dialog>
              <DialogTrigger asChild>
                <Button
                  size="sm"
                  className={`cursor-pointer rounded-xl h-8 px-3 text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 ${
                    isFocusing 
                      ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-rose-500/20' 
                      : 'bg-primary hover:bg-primary/95 text-primary-foreground shadow-primary/20'
                  }`}
                >
                  <BrainCircuit className="w-3.5 h-3.5" />
                  <span>{isFocusing ? 'Stop Focus' : 'Focus Mode'}</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-card border-border shadow-2xl max-w-sm">
                <DialogHeader>
                  <DialogTitle className="text-lg font-bold flex items-center gap-2">
                    <BrainCircuit className="w-5 h-5 text-primary" />
                    Focus Mode Config
                  </DialogTitle>
                  <DialogDescription className="text-xs mt-1 text-muted-foreground">
                    Activate Focus Mode to filter notifications, hide chat bubbles, and concentrate on your tasks.
                  </DialogDescription>
                </DialogHeader>

                <div className="py-4 space-y-3">
                  <label className="text-xs font-bold text-muted-foreground">Pomodoro Timer (Minutes)</label>
                  <Select 
                    value={String(focusTimerDuration)} 
                    onValueChange={(val) => setFocusTimerDuration(Number(val))}
                    disabled={isFocusing}
                  >
                    <SelectTrigger className="bg-muted/30 border-border">
                      <SelectValue placeholder="Select duration" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15">15 Minutes</SelectItem>
                      <SelectItem value="25">25 Minutes (Recommended)</SelectItem>
                      <SelectItem value="50">50 Minutes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <DialogFooter>
                  <Button
                    onClick={handleToggleFocusMode}
                    className="w-full bg-primary text-white hover:bg-primary/90 text-xs font-semibold cursor-pointer"
                  >
                    {isFocusing ? 'Deactivate Focus Mode' : 'Start Focus Ticker'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* Copy Link / Share Space Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyLink}
              className="border-border/80 hover:bg-primary hover:text-white text-xs h-8 px-3 rounded-xl cursor-pointer flex items-center gap-1.5 transition-all group"
              title="Copy share link for this study space"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400 group-hover:text-white transition-colors" />
                  <span className="text-emerald-400 group-hover:text-white font-semibold">Copied!</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-primary group-hover:text-white transition-colors" />
                  <span>Share</span>
                </>
              )}
            </Button>

            {/* Report Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push(`/study-spaces/${roomId}/report`)}
              className="border-border/80 hover:bg-primary hover:text-white text-xs h-8 px-3 rounded-xl cursor-pointer flex items-center gap-1.5 transition-colors group"
              title="View Study Space Report"
            >
              <Award className="w-3.5 h-3.5 text-primary group-hover:text-white transition-colors" />
              <span>Report</span>
            </Button>
          </div>
        </div>

        {/* Bottom Row: Live Study HUD Bar (Presence, Streak, Session Timer) */}
        <div className="relative z-10 pt-3 border-t border-border/40 flex items-center justify-between flex-wrap gap-2.5">
          {/* Live Presence: Studying Now */}
          <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-xl shadow-xs">
            <div className="flex -space-x-1.5 overflow-hidden items-center">
              {(onlineUsers.length > 0 ? onlineUsers : [{ username: currentMember?.user?.username || 'You', profileImage: currentMember?.user?.profile_image }]).slice(0, 3).map((u, i) => (
                <div key={i} className="inline-block h-5 w-5 rounded-full ring-2 ring-card overflow-hidden bg-primary/20">
                  {u.profileImage ? (
                    <img src={u.profileImage} alt={u.username} className="h-full w-full object-cover" />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-[8px] font-bold text-primary">
                      {(u.username || 'S')[0].toUpperCase()}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-[11px] font-bold text-emerald-400">
                {Math.max(1, onlineUsers.length)} Studying Now
              </span>
            </div>
          </div>

          {/* Right Metrics: Streak & Active Session Timer */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {/* Streak Indicator */}
            <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-xl shadow-xs">
              <Flame className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
              <span className="text-[10px] text-muted-foreground font-semibold">Streak:</span>
              <span className="text-xs font-black text-amber-400">{currentMember?.current_streak || 0}d</span>
            </div>

            {/* Focus Session Stopwatch */}
            <div className="flex items-center gap-1.5 bg-indigo-500/10 border border-indigo-500/20 px-3 py-1 rounded-xl shadow-xs">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              <span className="text-[10px] text-muted-foreground font-semibold">Session:</span>
              <span className="text-xs font-mono font-black text-indigo-300">
                {Math.floor(studySecondsElapsed / 60)}m {String(studySecondsElapsed % 60).padStart(2, '0')}s
              </span>
            </div>
          </div>
        </div>

        {/* Focus Active bar */}
        {isFocusing && (
          <div className="mt-4 p-3 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-center justify-between gap-4 animate-pulse">
            <span className="text-xs font-bold text-rose-500 flex items-center gap-2">
              <VolumeX className="w-4 h-4" />
              Focus Mode Active (Chat notification sounds muffled)
            </span>
            {focusTimerRemaining > 0 && (
              <span className="text-xs font-black text-rose-500">
                Remaining: {Math.floor(focusTimerRemaining / 60)}:
                {String(focusTimerRemaining % 60).padStart(2, '0')}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Mobile Segmented View Switcher */}
      <div className="xl:hidden flex items-center justify-center p-1 bg-muted/60 rounded-2xl border border-border relative">
        <button
          type="button"
          onClick={() => {
            setMobileTab('chat')
            playSystemSound('click')
          }}
          className={cn(
            "relative flex-1 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 select-none z-10",
            mobileTab === 'chat' ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {mobileTab === 'chat' && (
            <motion.div
              layoutId="activeMobileTabPill"
              className="absolute inset-0 bg-primary rounded-xl shadow-sm -z-10"
              transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            />
          )}
          <MessageSquare className="w-4 h-4" />
          <span>Discussion</span>
          {messages.length > 0 && (
            <span className={cn(
              "text-[9px] px-1.5 py-0.2 rounded-full font-bold",
              mobileTab === 'chat' ? "bg-primary-foreground/20 text-primary-foreground" : "bg-primary/20 text-primary"
            )}>
              {messages.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileTab('workspace')
            playSystemSound('click')
          }}
          className={cn(
            "relative flex-1 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 select-none z-10",
            mobileTab === 'workspace' ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {mobileTab === 'workspace' && (
            <motion.div
              layoutId="activeMobileTabPill"
              className="absolute inset-0 bg-primary rounded-xl shadow-sm -z-10"
              transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            />
          )}
          <BookOpen className="w-4 h-4" />
          <span>Workspace ({activeTab})</span>
        </button>
      </div>

      {/* 2. Main content Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6">
        
        {/* Left Column: Live Discussion */}
        <motion.div
          layout
          transition={{
            layout: {
              type: "spring",
              stiffness: 320,
              damping: 30,
              mass: 0.8
            }
          }}
          className={cn(
            "min-w-0 flex-col",
            mobileTab === 'chat' ? "flex" : "hidden",
            viewLayout === 'split' && "xl:flex xl:col-span-5",
            viewLayout === 'chat' && "xl:flex xl:col-span-12",
            viewLayout === 'workspace' && "xl:hidden"
          )}
        >
          <Card className={cn(
            "relative bg-card/40 border-border/60 backdrop-blur-md rounded-3xl flex flex-col justify-between overflow-hidden h-[540px] sm:h-[620px] xl:h-[75vh] max-h-[540px] sm:max-h-[620px] xl:max-h-[75vh] transition-all duration-300 w-full",
            viewLayout === 'chat' && "ring-1 ring-primary/40 shadow-2xl shadow-primary/10 border-primary/40"
          )}>
            {/* Creative Glowing Top Border Beam on Full-Width Mode */}
            <AnimatePresence>
              {viewLayout === 'chat' && (
                <motion.div
                  key="chat-top-beam"
                  initial={{ scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 }}
                  exit={{ scaleX: 0, opacity: 0 }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                  className="absolute top-0 left-0 right-0 h-[2.5px] bg-gradient-to-r from-transparent via-primary to-transparent z-30 pointer-events-none"
                />
              )}
            </AnimatePresence>

            <CardHeader className="pb-2.5 pt-3.5 px-3 sm:px-4 border-b border-border flex flex-row items-center justify-between shrink-0 bg-card/20">
              <div>
                <CardTitle className="text-sm font-bold flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-primary" />
                  Live Discussion
                  {viewLayout === 'chat' && (
                    <Badge variant="outline" className="hidden xl:inline-flex bg-primary/15 border-primary/30 text-primary text-[9px] font-black px-1.5 py-0 rounded-md">
                      FULL VIEW
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription className="text-[10px]">
                  {chatSearchQuery.trim() ? `Found ${displayedMessages.length} matches` : 'Discuss subjects, ask questions, and share insights.'}
                </CardDescription>
              </div>
              
              <div className="flex items-center gap-2">
                {/* Message Search Toggle */}
                {isChatSearching ? (
                  <div className="flex items-center gap-1 bg-muted/60 rounded-xl px-2 py-1 border border-border/80">
                    <Search className="w-3 h-3 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Search messages..."
                      value={chatSearchQuery}
                      onChange={(e) => setChatSearchQuery(e.target.value)}
                      className="text-[10px] bg-transparent outline-none w-20 sm:w-28 text-foreground"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setIsChatSearching(false)
                        setChatSearchQuery('')
                      }}
                      className="text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsChatSearching(true)}
                    className="h-7 w-7 text-muted-foreground hover:text-foreground cursor-pointer rounded-lg"
                    title="Search chat"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </Button>
                )}

                {/* Sound Toggle */}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setSoundEnabled(!soundEnabled)
                    toast.info(soundEnabled ? 'Chat sounds muted' : 'Chat sounds enabled')
                  }}
                  className="h-7 w-7 text-muted-foreground hover:text-foreground cursor-pointer rounded-lg"
                  title={soundEnabled ? "Mute notification sounds" : "Unmute notification sounds"}
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-primary" /> : <VolumeX className="w-3.5 h-3.5 text-muted-foreground" />}
                </Button>

                {/* Discussion Tab Switcher */}
                <div className="flex gap-1 bg-muted/50 p-0.5 rounded-lg border border-border">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setChatTab('all')}
                    className={`text-[10px] h-6 px-2.5 rounded-md cursor-pointer ${chatTab === 'all' ? 'bg-card text-foreground font-semibold shadow-xs' : 'text-muted-foreground'}`}
                  >
                    Chat
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setChatTab('questions')}
                    className={`text-[10px] h-6 px-2.5 rounded-md cursor-pointer ${chatTab === 'questions' ? 'bg-card text-foreground font-semibold shadow-xs' : 'text-muted-foreground'}`}
                  >
                    Q&A
                  </Button>
                </div>

                {/* 1-Click Maximize / Restore Chat Toggle */}
                {viewLayout === 'chat' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setViewLayout('split')
                      playSystemSound('click')
                    }}
                    className="hidden xl:flex h-7 text-xs px-2.5 rounded-xl gap-1.5 border-primary/40 bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all cursor-pointer font-bold shadow-xs"
                    title="Restore Split View"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Restore Split</span>
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setViewLayout('chat')
                      playSystemSound('click')
                    }}
                    className="hidden xl:flex h-7 w-7 text-muted-foreground hover:text-foreground cursor-pointer rounded-lg"
                    title="Maximize Discussion (Full Width)"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </CardHeader>
          
          <div className="flex-1 relative min-h-0">
            <div 
              ref={chatContainerRef} 
              onScroll={handleScroll}
              className="px-6 flex-1 h-full overflow-y-auto ss-chat-scrollbar p-3 sm:p-4 space-y-3" 
              data-lenis-prevent
            >

              {hasMoreEarlierMessages && displayedMessages.length > 0 && (
                <div className="flex justify-center my-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isLoadingEarlierMessages}
                    onClick={handleLoadEarlierMessages}
                    className="text-[11px] h-7 text-muted-foreground hover:text-foreground bg-muted/40 hover:bg-muted/70 rounded-full px-3 transition-all"
                  >
                    {isLoadingEarlierMessages ? (
                      <Loader2 className="w-3 h-3 animate-spin mr-1.5" />
                    ) : (
                      <ChevronUp className="w-3 h-3 mr-1.5" />
                    )}
                    Load earlier messages
                  </Button>
                </div>
              )}

              {displayedMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground py-10">
                  <HelpCircle className="w-10 h-10 text-muted-foreground/30 mb-2" />
                  <p className="text-xs">
                    {chatTab === 'questions' 
                      ? 'No questions posted on the Q&A wall yet.' 
                      : 'No messages yet. Say hello to get started!'}
                  </p>
                </div>
              ) : (
                displayedMessages.map((msg: any) => {
                  const isSelf = msg.user_id === currentUserId
                  const msgReactions = messageReactions.filter(r => r.message_id === msg.id)
                  
                  return (
                    <div 
                      key={msg.id} 
                      className={`flex gap-2 items-start w-full ${isSelf ? 'flex-row-reverse' : ''}`}
                    >
                      <div className="w-7 h-7 rounded-full bg-primary/10 border border-border flex items-center justify-center overflow-hidden shrink-0 mt-1 cursor-pointer" title={msg.user?.username || 'Student'}>
                        {msg.user?.profile_image ? (
                          <img src={msg.user.profile_image} alt={msg.user.username} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-[10px] font-bold text-muted-foreground">
                            {(msg.user?.username || 'S').substring(0, 1).toUpperCase()}
                          </span>
                        )}
                      </div>

                      <div className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
                        <div className={`flex items-center gap-1.5 mb-0.5 ${isSelf ? 'flex-row-reverse' : ''}`}>
                          <span className="text-[9px] text-muted-foreground font-semibold px-1">
                            {msg.user?.username || 'Student'}
                          </span>
                          {msg.created_at && (
                            <span className="text-[8px] text-muted-foreground/60 font-medium">
                              {formatMessageTime(msg.created_at)}
                            </span>
                          )}
                        </div>
                        
                        <div 
                          className={`p-2.5 rounded-2xl text-xs border shadow-sm leading-relaxed relative group break-words max-w-[72vw] sm:max-w-[260px] ${
                            msg.content.startsWith('[QUIZ:')
                              ? 'bg-indigo-500/5 border-indigo-500/20 text-foreground w-[72vw] sm:w-[340px] max-w-[72vw] sm:max-w-[340px]'
                              : msg.content.startsWith('[CHALLENGE:')
                                ? 'bg-rose-500/5 border-rose-500/20 text-foreground w-[72vw] sm:w-[340px] max-w-[72vw] sm:max-w-[340px]'
                                : msg.is_question 
                                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200' 
: isSelf 
                                    ? 'bg-primary text-primary-foreground border-primary/20' 
                                    : 'bg-muted/40 border-border text-foreground'
                          }`}
                        >
                           {(() => {
                            const challengeMatch = msg.content.match(/^\[CHALLENGE:([\w-]+)\] (.*)/)
                            if (challengeMatch) {
                              const challengeId = challengeMatch[1]
                              const c = challenges.find((x: any) => x.id === challengeId)
                              if (!c) {
                                return (
                                  <div className="p-1 flex items-center gap-2 text-rose-400">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span className="text-[10px] font-semibold">Loading Quiz Battle...</span>
                                  </div>
                                )
                              }
                              
                              const quizLink = `/quiz/${c.quiz?.department_slug}/${c.quiz?.subject_id}/${c.quiz_code}?roomId=${roomId}&challengeId=${c.id}`
                              const isCompleted = c.status === 'completed'
                              
                              return (
                                <div className="space-y-2 min-w-[200px] sm:min-w-[280px]">
                                  <div className="flex items-center justify-between gap-4">
                                    <span className="text-[9px] font-black text-rose-500 flex items-center gap-1">
                                      <Swords className="w-3.5 h-3.5 text-rose-500 animate-bounce" />
                                      QUIZ CHALLENGE BATTLE
                                    </span>
                                    <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full ${isCompleted ? 'bg-green-500/10 text-green-500' : 'bg-rose-500/10 text-rose-500'}`}>
                                      {isCompleted ? 'Completed' : 'Active'}
                                    </span>
                                  </div>
                                  <h4 className="text-xs font-bold text-foreground leading-relaxed">{c.quiz?.name || 'Quiz'}</h4>
                                  <p className="text-[10px] text-muted-foreground">
                                    {c.quiz?.questions_count} Questions • Started by {c.starter?.username || 'Student'}
                                  </p>
                                  
                                  <Button
                                    size="sm"
                                    disabled={isCompleted}
                                    onClick={() => router.push(quizLink)}
                                    className="w-full bg-rose-500 text-white hover:bg-rose-600 font-bold text-[10px] h-7 px-3.5 cursor-pointer rounded-lg mt-1"
                                  >
                                    {isCompleted ? 'Battle Ended' : 'Solve Quiz & Win!'}
                                  </Button>
                                </div>
                              )
                            }

                            const quizMatch = msg.content.match(/^\[QUIZ:([\w-]+)\] (.*)/)
                            if (quizMatch) {
                              const quizId = quizMatch[1]
                              const q = chatQuizzes.find((x: any) => x.id === quizId)
                              if (!q) {
                                return (
                                  <div className="p-1 flex items-center gap-2 text-indigo-400">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span className="text-[10px] font-semibold">Loading Quiz Battle...</span>
                                  </div>
                                )
                              }
                              
                              const myAnswer = q.answers?.find((a: any) => a.user_id === currentUserId)
                              const isExpired = isQuizExpired(q)
                              
                              return (
                                <div className="space-y-2 min-w-[200px] sm:min-w-[280px]">
                                  <div className="flex items-center justify-between gap-4">
                                    <span className="text-[9px] font-black text-indigo-400 flex items-center gap-1">
                                      <BrainCircuit className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
                                      QUIZ BATTLE
                                    </span>
                                    <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full ${isExpired ? 'bg-muted text-muted-foreground' : 'bg-indigo-500/10 text-indigo-400'}`}>
                                      {isExpired ? 'Expired' : 'Active'}
                                    </span>
                                  </div>
                                  <h4 className="text-xs font-bold text-foreground leading-relaxed">{q.question}</h4>
                                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                                    {q.options.map((opt: string, idx: number) => {
                                      const isCorrectChoice = opt === q.correct_answer
                                      const hasVotedThis = myAnswer?.answer === opt
                                      return (
                                        <Button
                                          key={idx}
                                          size="sm"
                                          variant={hasVotedThis ? (isCorrectChoice ? 'default' : 'destructive') : 'outline'}
                                          disabled={!!myAnswer || isExpired}
                                          onClick={() => handleSubmitQuizAnswer(q.id, opt)}
                                          className="h-7 text-[9px] font-semibold text-left justify-start px-2.5 rounded-lg cursor-pointer"
                                        >
                                          {opt}
                                        </Button>
                                      )
                                    })}
                                  </div>
                                </div>
                              )
                            }
                            
                            const replyMatch = msg.content.match(/^\[REPLY:([^:]+):([^:]+):([^\]]+)\]\s*([\s\S]*)$/)
                            if (replyMatch) {
                              const quotedUser = replyMatch[2]
                              const quotedSnippet = replyMatch[3]
                              const actualBody = replyMatch[4]
                              return (
                                <>
                                  <div className="mb-1.5 p-1.5 rounded-xl bg-black/10 dark:bg-white/10 border-l-2 border-primary text-[10px] flex flex-col gap-0.5 select-none">
                                    <span className="font-bold text-primary flex items-center gap-1">
                                      <CornerDownRight className="w-3 h-3 shrink-0" />
                                      @{quotedUser}
                                    </span>
                                    <span className="text-muted-foreground line-clamp-1 italic">{quotedSnippet}</span>
                                  </div>
                                  {msg.is_question && (
                                    <Badge className="bg-amber-500 text-white font-semibold text-[8px] h-4 py-0 px-1 mb-1.5 flex items-center gap-0.5 w-fit">
                                      <HelpCircle className="w-2.5 h-2.5" />
                                      QUESTION
                                    </Badge>
                                  )}
                                  <p className="whitespace-pre-wrap">{renderMessageContent(actualBody)}</p>
                                </>
                              )
                            }

                            return (
                              <>
                                {msg.is_question && (
                                  <Badge className="bg-amber-500 text-white font-semibold text-[8px] h-4 py-0 px-1 mb-1.5 flex items-center gap-0.5 w-fit">
                                    <HelpCircle className="w-2.5 h-2.5" />
                                    QUESTION
                                  </Badge>
                                )}
                                <p className="whitespace-pre-wrap">{renderMessageContent(msg.content)}</p>
                              </>
                            )
                          })()}

                          {/* Reaction popover with Reply button */}
                          <div className="absolute top-[-14px] right-2 z-10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 bg-card border border-border/80 px-1.5 py-0.5 rounded-lg shadow-md">
                            <button
                              type="button"
                              onClick={() => setReplyingTo({
                                id: msg.id,
                                username: msg.user?.username || 'Student',
                                content: msg.content.replace(/^\[REPLY:[^\]]+\]\s*/, '')
                              })}
                              className="text-[10px] font-semibold text-muted-foreground hover:text-primary flex items-center gap-0.5 px-1 py-0.5 rounded cursor-pointer transition-colors"
                              title="Reply to this message"
                            >
                              <Reply className="w-3 h-3 mr-0.5" />
                              <span>Reply</span>
                            </button>
                            <div className="w-px h-3 bg-border/80 mx-0.5" />
                            {['👍', '❤️', '🔥', '🚀', '🎉', '🦎', '👎'].map(emoji => (
                              <motion.button
                                key={emoji}
                                type="button"
                                whileHover={{ scale: 1.3, rotate: 8 }}
                                whileTap={{ scale: 0.9 }}
                                transition={{ type: 'spring', stiffness: 450, damping: 15 }}
                                onClick={() => handleMessageReaction(msg.id, emoji)}
                                className="text-xs cursor-pointer p-0.5 focus:outline-none"
                              >
                                {emoji}
                              </motion.button>
                            ))}
                          </div>
                        </div>

                        {/* Displayed reactions with smooth spring bounce interactions */}
                        {msgReactions.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {Array.from(new Set(msgReactions.map(r => r.emoji))).map(emoji => {
                              const count = msgReactions.filter(r => r.emoji === emoji).length
                              const reactedByMe = msgReactions.some(r => r.emoji === emoji && r.user_id === currentUserId)
                              return (
                                <motion.button
                                  key={emoji}
                                  whileHover={{ scale: 1.15 }}
                                  whileTap={{ scale: 0.9 }}
                                  initial={{ scale: 0.8, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  transition={{ type: 'spring', stiffness: 350, damping: 18 }}
                                  onClick={() => handleMessageReaction(msg.id, emoji)}
                                  className={`inline-flex items-center gap-1.5 text-[9px] px-2 py-0.5 rounded-full border transition-colors cursor-pointer select-none ${
                                    reactedByMe 
                                      ? 'bg-primary/10 border-primary text-primary font-semibold' 
                                      : 'bg-muted/30 border-border text-muted-foreground hover:bg-muted'
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  <span>{count}</span>
                                </motion.button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })
              )}

              {/* Typing indicator with pulsing bouncing animation dots */}
              <AnimatePresence>
                {typingUsers.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="flex items-center gap-2 text-[10px] text-muted-foreground px-2 py-1 bg-muted/40 w-fit rounded-lg border border-border/40 mt-1"
                  >
                    <span className="flex gap-0.5 items-center">
                      <span className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </span>
                    <span>
                      {typingUsers.map(u => u.username).join(', ')} {typingUsers.length === 1 ? 'is typing...' : 'are typing...'}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <AnimatePresence>
              {showScrollButton && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="absolute bottom-4 right-4 z-40"
                >
                  <Button
                    type="button"
                    onClick={handleScrollToBottom}
                    size="icon"
                    className="rounded-full w-9 h-9 bg-primary/95 text-primary-foreground hover:bg-primary shadow-lg border border-border cursor-pointer transition-colors"
                    aria-label="Scroll to bottom"
                  >
                    <ArrowDown className="w-5 h-5" />
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          
          <form onSubmit={handleSendMessage} className="p-3 sm:p-4 border-t border-border bg-muted/20 shrink-0">
            {/* Active Replying Banner */}
            {replyingTo && (
              <div className="flex items-center justify-between px-3 py-1.5 mb-2 bg-primary/10 border border-primary/20 rounded-xl text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Reply className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="text-[11px] text-muted-foreground truncate">
                    Replying to <strong className="text-primary">@{replyingTo.username}</strong>: <span className="italic">{replyingTo.content.slice(0, 50)}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="text-muted-foreground hover:text-foreground text-xs p-0.5 rounded-full cursor-pointer shrink-0 ml-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex gap-2 items-center">
              <div className="relative flex-1">
                {showSuggestions && filteredSuggestions.length > 0 && (
                  <div className="absolute bottom-full mb-2 left-0 w-full max-h-48 overflow-y-auto bg-card/95 border border-border/80 rounded-2xl shadow-2xl z-50 p-1.5 backdrop-blur-md" data-lenis-prevent>
                    <div className="text-[10px] font-bold text-muted-foreground px-2 py-1 uppercase tracking-wider border-b border-border/40">
                      Mention Space Members
                    </div>
                    {filteredSuggestions.map((suggestion: any, index: number) => {
                      const isSelected = index === selectedSuggestionIndex
                      const user = suggestion.user
                      return (
                        <div
                          key={user.username}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectSuggestion(user.username);
                          }}
                          className={`flex items-center gap-2 p-2 rounded-xl text-xs cursor-pointer transition-all ${
                            isSelected 
                              ? 'bg-primary text-primary-foreground font-bold' 
                              : 'text-foreground hover:bg-muted/50'
                          }`}
                        >
                          <div className="w-5 h-5 rounded-full bg-primary/10 border border-border flex items-center justify-center overflow-hidden shrink-0">
                            {user.profile_image ? (
                              <img src={user.profile_image} alt={user.username} className="w-full h-full object-cover" />
                            ) : (
                              <Users className="w-3 h-3 text-muted-foreground" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold block truncate">
                              @{user.username}
                            </span>
                            {user.specialization && (
                              <span className={`text-[9px] block truncate ${isSelected ? 'text-primary-foreground/75' : 'text-muted-foreground'}`}>
                                {user.specialization}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
                <Input 
                  placeholder={
                    room.only_admins_can_send_messages && !canManage 
                      ? "Only admins can send messages in this chat..." 
                      : isQuestionInput 
                        ? "Type your study question..." 
                        : "Send a message..."
                  }
                  value={chatInput}
                  onChange={handleInputChange}
                  onKeyDown={handleInputKeyDown}
                  className="bg-card border-border text-xs w-full rounded-xl h-9 animate-none"
                  maxLength={400}
                  disabled={room.only_admins_can_send_messages && !canManage}
                />
              </div>
              <Button 
                type="submit" 
                size="icon" 
                className="bg-primary text-primary-foreground h-9 w-9 shrink-0 cursor-pointer rounded-xl"
                disabled={room.only_admins_can_send_messages && !canManage}
              >
                <Send className="w-3.5 h-3.5" />
              </Button>
            </div>
            
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
              <div className="flex items-center gap-1.5">
                <input 
                  type="checkbox"
                  id="is-question"
                  checked={isQuestionInput}
                  onChange={e => setIsQuestionInput(e.target.checked)}
                  className="rounded border-border text-amber-500 focus:ring-amber-500 h-3.5 w-3.5 cursor-pointer bg-card"
                  disabled={room.only_admins_can_send_messages && !canManage}
                />
                <label htmlFor="is-question" className="text-[10px] text-muted-foreground font-medium cursor-pointer select-none">
                  Highlight as Q&A Question
                </label>
              </div>

              {/* Inline Quiz battle creator trigger */}
              {canManage && (
                <button
                  type="button"
                  onClick={() => setOpenQuizCreator(true)}
                  className="text-[9px] font-black text-indigo-400 hover:text-indigo-500 transition-colors uppercase cursor-pointer"
                >
                  + Add Quiz Question
                </button>
              )}
            </div>
          </form>
        </Card>
      </motion.div>

      {/* Right Column: Workspace Tabs */}
      <motion.div
        layout
        transition={{
          layout: {
            type: "spring",
            stiffness: 320,
            damping: 30,
            mass: 0.8
          }
        }}
        className={cn(
          "min-w-0 flex-col",
          mobileTab === 'workspace' ? "flex" : "hidden",
          viewLayout === 'split' && "xl:flex xl:col-span-7",
          viewLayout === 'workspace' && "xl:flex xl:col-span-12",
          viewLayout === 'chat' && "xl:hidden"
        )}
      >
        <Card className={cn(
          "relative bg-card/40 border-border/60 backdrop-blur-md rounded-3xl flex flex-col justify-between min-h-[540px] sm:min-h-[620px] xl:h-[75vh] max-h-[540px] sm:max-h-[620px] xl:max-h-[75vh] overflow-hidden transition-all duration-300 w-full",
          viewLayout === 'workspace' && "ring-1 ring-primary/40 shadow-2xl shadow-primary/10 border-primary/40"
        )}>
          {/* Creative Glowing Top Border Beam on Full-Width Mode */}
          <AnimatePresence>
            {viewLayout === 'workspace' && (
              <motion.div
                key="workspace-top-beam"
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                exit={{ scaleX: 0, opacity: 0 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                className="absolute top-0 left-0 right-0 h-[2.5px] bg-gradient-to-r from-transparent via-primary to-transparent z-30 pointer-events-none"
              />
            )}
          </AnimatePresence>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full h-full flex flex-col min-h-0">
            <CardHeader className="pb-2.5 pt-3.5 px-3 sm:px-4 border-b border-border/70 shrink-0 bg-card/20">
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-bold flex items-center gap-1.5 text-foreground">
                      <BookOpen className="w-4 h-4 text-primary" />
                      Workspace
                      {viewLayout === 'workspace' && (
                        <Badge variant="outline" className="hidden xl:inline-flex bg-primary/15 border-primary/30 text-primary text-[9px] font-black px-1.5 py-0 rounded-md">
                          FULL VIEW
                        </Badge>
                      )}
                    </CardTitle>
                    <CardDescription className="text-[10px] text-muted-foreground">Notes scratchpad, quiz battles, polls, daily tasks and drive files.</CardDescription>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    {activeTab === 'settings' && (
                      <Badge variant="outline" className="text-[9px] py-0 h-5 border-primary/30 bg-primary/10 text-primary font-bold">
                        Settings
                      </Badge>
                    )}
                    {viewLayout === 'workspace' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setViewLayout('split')
                          playSystemSound('click')
                        }}
                        className="hidden xl:flex h-7 text-xs px-2.5 rounded-xl gap-1.5 border-primary/40 bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all cursor-pointer font-bold shadow-xs"
                        title="Restore Split View"
                      >
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>Restore Split</span>
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setViewLayout('workspace')
                          playSystemSound('click')
                        }}
                        className="hidden xl:flex h-7 w-7 text-muted-foreground hover:text-foreground cursor-pointer rounded-lg"
                        title="Maximize Workspace (Full Width)"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
                
                {/* 6 Clean Workspace Tabs (No leaderboard needed) */}
                <TabsList className="grid grid-cols-3 sm:grid-cols-6 gap-1 bg-muted/40 border border-border/60 p-1 rounded-xl h-auto">
                  <TabsTrigger value="notes" className="text-[10px] h-7 rounded-lg data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs px-1.5 cursor-pointer font-medium flex items-center justify-center gap-1">
                    <FileText className="w-3 h-3 text-primary shrink-0" />
                    <span className="truncate">Notes</span>
                  </TabsTrigger>
                  <TabsTrigger value="quizzes" className="text-[10px] h-7 rounded-lg data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs px-1.5 cursor-pointer font-medium flex items-center justify-center gap-1">
                    <Swords className="w-3 h-3 text-rose-500 shrink-0" />
                    <span className="truncate">Quizzes</span>
                  </TabsTrigger>
                  <TabsTrigger value="polls" className="text-[10px] h-7 rounded-lg data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs px-1.5 cursor-pointer font-medium flex items-center justify-center gap-1">
                    <Pin className="w-3 h-3 text-indigo-400 shrink-0" />
                    <span className="truncate">Polls</span>
                    {polls.length > 0 && <span className="text-[8px] px-1 py-0.2 rounded-full bg-indigo-500/20 text-indigo-400 font-bold shrink-0">{polls.length}</span>}
                  </TabsTrigger>
                  <TabsTrigger value="daily" className="text-[10px] h-7 rounded-lg data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs px-1.5 cursor-pointer font-medium flex items-center justify-center gap-1">
                    <CheckCircle className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span className="truncate">Tasks</span>
                  </TabsTrigger>
                  <TabsTrigger value="resources" className="text-[10px] h-7 rounded-lg data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs px-1.5 cursor-pointer font-medium flex items-center justify-center gap-1">
                    <FolderOpen className="w-3 h-3 text-amber-400 shrink-0" />
                    <span className="truncate">Drive</span>
                    {resources.length > 0 && <span className="text-[8px] px-1 py-0.2 rounded-full bg-amber-500/20 text-amber-400 font-bold shrink-0">{resources.length}</span>}
                  </TabsTrigger>
                  <TabsTrigger value="settings" className="text-[10px] h-7 rounded-lg data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs px-1.5 cursor-pointer font-medium flex items-center justify-center gap-1">
                    <Settings className="w-3 h-3 text-muted-foreground shrink-0" />
                    <span className="truncate">Settings</span>
                    {members.filter((m: any) => m.status === 'pending').length > 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                    )}
                  </TabsTrigger>
                </TabsList>
              </div>
            </CardHeader>
            
            <CardContent className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 ss-chat-scrollbar" data-lenis-prevent>
              
              {/* Tab 1: Scratchpad */}
              <TabsContent value="notes" className="h-full mt-0 focus-visible:outline-none flex flex-col relative">
                {/* Zen Focus Mode Overlay */}
                {isZenNotes && (
                  <div className="fixed inset-0 z-[100] bg-background/95 backdrop-blur-md flex flex-col p-3 sm:p-6 animate-in fade-in duration-200">
                    <div className="max-w-5xl w-full mx-auto flex-1 flex flex-col min-h-0 bg-card border border-border/80 rounded-2xl shadow-2xl overflow-hidden">
                      <div className="p-3 sm:p-4 border-b border-border flex items-center justify-between bg-muted/20 shrink-0 flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-primary" />
                          <span className="text-xs sm:text-sm font-bold text-foreground">Zen Focus Notes</span>
                          <Badge variant="outline" className="text-[10px] text-muted-foreground border-border">
                            {scratchpad.trim() ? scratchpad.trim().split(/\s+/).filter(Boolean).length : 0} words
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              navigator.clipboard.writeText(scratchpad)
                              toast.success('Notes copied to clipboard!')
                            }}
                            className="h-7 text-xs cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 mr-1" />
                            Copy
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              const blob = new Blob([scratchpad], { type: 'text/markdown;charset=utf-8' })
                              const url = URL.createObjectURL(blob)
                              const a = document.createElement('a')
                              a.href = url
                              a.download = `${(room?.name || 'study_notes').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_')}.md`
                              a.click()
                              URL.revokeObjectURL(url)
                              toast.success('Downloaded notes as Markdown (.md)')
                            }}
                            className="h-7 text-xs cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 mr-1" />
                            Export .md
                          </Button>
                          {canManage && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setIsEditingNotes(!isEditingNotes)}
                              className="h-7 text-xs cursor-pointer"
                            >
                              {isEditingNotes ? <Eye className="w-3.5 h-3.5 mr-1" /> : <Edit3 className="w-3.5 h-3.5 mr-1" />}
                              {isEditingNotes ? 'View Preview' : 'Edit Notes'}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() => setIsZenNotes(false)}
                            className="h-7 text-xs cursor-pointer bg-primary text-primary-foreground"
                          >
                            <Minimize2 className="w-3.5 h-3.5 mr-1" />
                            Exit Zen
                          </Button>
                        </div>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 ss-chat-scrollbar">
                        {!isEditingNotes ? (
                          scratchpad.trim() ? (
                            <SummaryRenderer content={scratchpad} className="text-sm leading-relaxed text-foreground select-text max-w-4xl mx-auto" />
                          ) : (
                            <p className="text-muted-foreground text-center py-20">No notes written yet.</p>
                          )
                        ) : (
                          <Textarea
                            placeholder="Write notes here in markdown..."
                            value={scratchpad}
                            onChange={handleScratchpadChange}
                            onBlur={() => canManage && saveScratchpadContent(scratchpad)}
                            className="w-full h-full min-h-[450px] border-none focus-visible:ring-0 resize-none bg-transparent text-sm leading-relaxed font-mono ss-chat-scrollbar"
                            readOnly={!canManage}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pb-2 mb-2 border-b border-border shrink-0 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground font-bold flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-primary" />
                      Collaborative Notes
                    </span>
                    <span className="text-[9px] text-muted-foreground/70 hidden sm:inline">
                      ({scratchpad.trim() ? scratchpad.trim().split(/\s+/).filter(Boolean).length : 0} words · {scratchpad.length} chars)
                    </span>
                  </div>

                  <div className="flex items-center gap-1 sm:gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (!scratchpad) return
                        navigator.clipboard.writeText(scratchpad)
                        toast.success('Notes copied to clipboard!')
                      }}
                      className="h-6 text-[9px] px-1.5 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer flex items-center gap-1"
                      title="Copy Markdown"
                    >
                      <Copy className="w-3 h-3" />
                      <span className="hidden md:inline">Copy</span>
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (!scratchpad) return
                        const blob = new Blob([scratchpad], { type: 'text/markdown;charset=utf-8' })
                        const url = URL.createObjectURL(blob)
                        const a = document.createElement('a')
                        a.href = url
                        a.download = `${(room?.name || 'study_notes').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_')}.md`
                        a.click()
                        URL.revokeObjectURL(url)
                        toast.success('Downloaded notes as Markdown (.md)')
                      }}
                      className="h-6 text-[9px] px-1.5 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer flex items-center gap-1"
                      title="Download Markdown"
                    >
                      <Download className="w-3 h-3" />
                      <span className="hidden md:inline">Export .md</span>
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsZenNotes(true)}
                      className="h-6 text-[9px] px-1.5 text-muted-foreground hover:text-primary rounded-lg cursor-pointer flex items-center gap-1"
                      title="Distraction-Free Zen Mode"
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span className="hidden md:inline">Zen</span>
                    </Button>

                    <div className="h-3 w-px bg-border/40 mx-0.5" />

                    {!canManage ? (
                      <span className="text-[9px] text-muted-foreground flex items-center gap-0.5 font-bold">
                        Read Only
                      </span>
                    ) : isSaving ? (
                      <span className="text-[9px] text-primary flex items-center gap-1 font-bold">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Saving...
                      </span>
                    ) : hasUnsavedChanges ? (
                      <Button 
                        size="sm" 
                        variant="default"
                        onClick={() => saveScratchpadContent(scratchpad)}
                        className="h-6 text-[9px] px-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer rounded-lg"
                      >
                        Save Changes *
                      </Button>
                    ) : (
                      <span className="text-[9px] text-emerald-500 flex items-center gap-0.5 font-bold">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                        Saved
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex-1 relative flex flex-col min-h-0">
                  {/* Floating Action Button for Admins */}
                  {canManage && (
                    <div className="absolute top-2.5 right-2.5 z-30">
                      {!isEditingNotes ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setIsEditingNotes(true)}
                          className="h-7 text-[10px] bg-background/90 hover:bg-background border border-border/80 shadow-md backdrop-blur-sm text-foreground flex items-center gap-1 px-2.5 rounded-lg cursor-pointer transition-all active:scale-95"
                        >
                          <Edit3 className="w-3 h-3 text-primary" />
                          Edit Notes
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setIsEditingNotes(false)
                            saveScratchpadContent(scratchpad)
                          }}
                          className="h-7 text-[10px] bg-primary text-primary-foreground hover:bg-primary/90 shadow-md flex items-center gap-1 px-2.5 rounded-lg cursor-pointer transition-all active:scale-95"
                        >
                          <Eye className="w-3 h-3" />
                          View Preview
                        </Button>
                      )}
                    </div>
                  )}

                  {!isEditingNotes ? (
                    <div className="flex-1 overflow-y-auto bg-muted/15 border border-border/20 rounded-2xl p-4 min-h-[220px] ss-chat-scrollbar" data-lenis-prevent>
                      {scratchpad.trim() ? (
                        <SummaryRenderer content={scratchpad} className="text-[11px] leading-relaxed text-foreground select-text" />
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground py-16">
                          <FileText className="w-10 h-10 text-muted-foreground/30 mb-2" />
                          <p className="text-xs">No notes added yet.</p>
                          {canManage && (
                            <Button
                              type="button"
                              size="sm"
                              variant="link"
                              onClick={() => setIsEditingNotes(true)}
                              className="text-primary text-xs font-semibold mt-2 cursor-pointer"
                            >
                              Start writing notes
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col min-h-0 relative bg-muted/15 border border-border/20 rounded-2xl overflow-hidden">
                      {/* Rich Formatting Toolbar */}
                      <div className="flex flex-wrap items-center gap-1 p-2 border-b border-border/20 bg-muted/10">
                        {/* Heading 1 & 2 */}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('# ', '', 'Heading 1')
                          }}
                          className="h-7 px-1.5 text-[10px] font-bold text-muted-foreground hover:text-foreground rounded"
                          title="Heading 1"
                        >
                          <Heading1 className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('## ', '', 'Heading 2')
                          }}
                          className="h-7 px-1.5 text-[10px] font-bold text-muted-foreground hover:text-foreground rounded"
                          title="Heading 2"
                        >
                          <Heading2 className="w-3.5 h-3.5" />
                        </Button>

                        <div className="h-4 w-px bg-border/20 mx-0.5" />

                        {/* Basic formatting */}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('**', '**', 'Bold')
                          }}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground rounded px-0 text-xs font-bold"
                          title="Bold"
                        >
                          B
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('*', '*', 'Italic')
                          }}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground rounded px-0 text-xs italic"
                          title="Italic"
                        >
                          I
                        </Button>

                        <div className="h-4 w-px bg-border/20 mx-0.5" />

                        {/* List, Checklist & Code */}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('- ', '', 'List item')
                          }}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground rounded px-0"
                          title="Bullet List"
                        >
                          <List className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('- [ ] ', '', 'Checklist task')
                          }}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground rounded px-0"
                          title="Task Checklist"
                        >
                          <CheckSquare className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('\n```\n', '\n```\n', 'code snippet')
                          }}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground rounded px-0"
                          title="Code Block"
                        >
                          <Code className="w-3.5 h-3.5" />
                        </Button>

                        <div className="h-4 w-px bg-border/20 mx-0.5" />

                        {/* Colors */}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('[red]', '[/red]', 'Red Text')
                          }}
                          className="h-7 text-[10px] text-red-400 hover:text-red-300 rounded px-1.5 flex items-center gap-1 hover:bg-red-500/5 font-semibold"
                          title="Red Text"
                        >
                          <div className="w-2 h-2 rounded-full bg-red-500" />
                          Red
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('[blue]', '[/blue]', 'Blue Text')
                          }}
                          className="h-7 text-[10px] text-blue-400 hover:text-blue-300 rounded px-1.5 flex items-center gap-1 hover:bg-blue-500/5 font-semibold"
                          title="Blue Text"
                        >
                          <div className="w-2 h-2 rounded-full bg-blue-500" />
                          Blue
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('[green]', '[/green]', 'Green Text')
                          }}
                          className="h-7 text-[10px] text-emerald-400 hover:text-emerald-300 rounded px-1.5 flex items-center gap-1 hover:bg-emerald-500/5 font-semibold"
                          title="Green Text"
                        >
                          <div className="w-2 h-2 rounded-full bg-emerald-500" />
                          Green
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('[yellow]', '[/yellow]', 'Yellow Text')
                          }}
                          className="h-7 text-[10px] text-yellow-400 hover:text-yellow-300 rounded px-1.5 flex items-center gap-1 hover:bg-yellow-500/5 font-semibold"
                          title="Yellow Text"
                        >
                          <div className="w-2 h-2 rounded-full bg-yellow-500" />
                          Yellow
                        </Button>

                        <div className="h-4 w-px bg-border/20 mx-0.5" />

                        {/* Highlight */}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('[bg=yellow]', '[/bg]', 'Highlighted Text')
                          }}
                          className="h-7 text-[10px] text-yellow-400 hover:text-yellow-300 rounded px-1.5 hover:bg-yellow-500/5 font-semibold flex items-center gap-1"
                          title="Highlight"
                        >
                          <Highlighter className="w-3 h-3" />
                          Highlight
                        </Button>

                        {/* Math */}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            insertText('$', '$', 'f(x) = x^2')
                          }}
                          className="h-7 text-[10px] text-violet-400 hover:text-violet-300 rounded px-1.5 flex items-center gap-0.5 hover:bg-violet-500/5 font-semibold font-mono"
                          title="Math Formula"
                        >
                          ∑ Math
                        </Button>
                      </div>
                      <Textarea 
                        ref={notesTextareaRef}
                        placeholder="Collaborate on summaries, outline lectures, or copy notes here. Markdown is fully supported! Click 'View Preview' or click out to sync changes with group members."
                        value={scratchpad}
                        onChange={handleScratchpadChange}
                        onBlur={() => canManage && saveScratchpadContent(scratchpad)}
                        className="w-full flex-1 border-none focus-visible:ring-0 resize-none bg-transparent p-4 text-xs leading-relaxed font-mono ss-chat-scrollbar"
                        readOnly={!canManage}
                      />
                    </div>
                  )}
                </div>
              </TabsContent>
              
              {/* Tab 2: Quiz Battles & Standings */}
              <TabsContent value="quizzes" className="h-full mt-0 focus-visible:outline-none flex flex-col">
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <div className="flex items-center gap-1.5">
                      <Swords className="w-4 h-4 text-rose-500 animate-bounce" />
                      <span className="text-xs font-bold text-foreground">Quiz Battles & Standings</span>
                      <Badge variant="outline" className="text-[9px] py-0 h-4 border-rose-500/30 bg-rose-500/10 text-rose-500 font-bold">
                        {challenges.length} Active
                      </Badge>
                    </div>
                    
                    {canManage && (
                      <Dialog open={openChallenge} onOpenChange={setOpenChallenge}>
                        <DialogTrigger asChild>
                          <Button
                            size="sm"
                            disabled={availableQuizzes.length === 0}
                            className="h-6 text-[10px] bg-rose-500 text-white hover:bg-rose-600 font-bold cursor-pointer rounded-lg shadow-sm"
                          >
                            <Plus className="w-3 h-3 mr-1" />
                            Start Battle
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="bg-card border-border shadow-2xl">
                          <DialogHeader>
                            <DialogTitle className="text-lg font-bold">Launch a Quiz Battle</DialogTitle>
                            <DialogDescription className="text-xs mt-1 text-muted-foreground">
                              Start a live quiz challenge for all space members. Scores & live standings will be tracked in real time.
                            </DialogDescription>
                          </DialogHeader>
                          <div className="py-4 space-y-4">
                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-muted-foreground">Select Quiz</label>
                              <Select value={selectedQuizCode} onValueChange={setSelectedQuizCode}>
                                <SelectTrigger className="bg-muted/30 border-border text-sm">
                                  <SelectValue placeholder="Choose a department quiz..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {availableQuizzes.length === 0 ? (
                                    <SelectItem value="none" disabled>No quizzes available for your level</SelectItem>
                                  ) : (
                                    availableQuizzes.map((q: any) => (
                                      <SelectItem key={q.code} value={q.code}>
                                        {q.name} ({q.questions_count} Qs)
                                      </SelectItem>
                                    ))
                                  )}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <DialogFooter>
                            <Button 
                              variant="outline" 
                              size="sm" 
                              onClick={() => setOpenChallenge(false)}
                              className="border-border hover:bg-muted text-sm cursor-pointer"
                            >
                              Cancel
                            </Button>
                            <Button 
                              onClick={handleLaunchChallenge}
                              disabled={isPending || availableQuizzes.length === 0 || !selectedQuizCode}
                              className="bg-rose-500 text-white hover:bg-rose-600 font-semibold text-sm cursor-pointer"
                            >
                              Launch Battle
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    )}
                  </div>
                  
                  {challenges.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground flex flex-col items-center justify-center">
                      <Swords className="w-8 h-8 text-muted-foreground/30 mb-2" />
                      <p className="text-xs font-medium">No active battles yet. Launch a quiz to ignite the competition!</p>
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {challenges.map((c: any) => {
                        const quizLink = `/quiz/${c.quiz?.department_slug}/${c.quiz?.subject_id}/${c.quiz_code}?roomId=${roomId}&challengeId=${c.id}`
                        const standings = c.standings || []
                        const myStanding = standings.find((s: any) => s.userId === currentUserId)
                        const myRank = standings.findIndex((s: any) => s.userId === currentUserId) + 1
                        const isExpanded = !!expandedStandings[c.id]
                        const top3 = standings.slice(0, 3)

                        return (
                          <div 
                            key={c.id}
                            className="p-3.5 bg-gradient-to-br from-card/80 via-card/40 to-muted/20 border border-border/80 rounded-2xl space-y-3 shadow-sm hover:border-rose-500/30 transition-all"
                          >
                            {/* Header: Title, info & Solve button */}
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="text-xs font-black text-foreground line-clamp-1">{c.quiz?.name || 'Quiz Challenge'}</h4>
                                  <Badge className="bg-rose-500/10 text-rose-500 border-rose-500/20 text-[9px] py-0 h-4 font-bold">
                                    {c.status === 'completed' ? '🏁 Finished' : '⚔️ Live Battle'}
                                  </Badge>
                                </div>
                                <p className="text-[10px] text-muted-foreground flex items-center gap-2">
                                  <span>{c.quiz?.questions_count || 10} Questions</span>
                                  <span>•</span>
                                  <span>Started by <strong className="text-foreground/80">{c.starter?.username || 'Member'}</strong></span>
                                  <span>•</span>
                                  <span className="text-primary font-semibold">{standings.length} completed</span>
                                </p>
                              </div>

                              <Button 
                                size="sm" 
                                onClick={() => router.push(quizLink)}
                                className={`text-[10px] h-7 px-3.5 font-bold cursor-pointer rounded-xl shrink-0 transition-all active:scale-95 shadow-sm ${
                                  myStanding 
                                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30' 
                                    : 'bg-rose-500 text-white hover:bg-rose-600 shadow-rose-500/20'
                                }`}
                              >
                                {myStanding ? `✓ Solved (${myStanding.score}%)` : '⚔️ Solve Quiz'}
                              </Button>
                            </div>

                            {/* Battle Standings Podium / Summary */}
                            {standings.length > 0 ? (
                              <div className="bg-muted/30 border border-border/50 rounded-xl p-2.5 space-y-2">
                                <div className="flex items-center justify-between text-[10px] text-muted-foreground font-semibold">
                                  <span className="flex items-center gap-1 text-foreground font-bold">
                                    <Trophy className="w-3.5 h-3.5 text-yellow-500" />
                                    Battle Standings
                                  </span>
                                  {myStanding && (
                                    <span className="text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
                                      Your Rank: #{myRank} ({myStanding.score}%)
                                    </span>
                                  )}
                                </div>

                                {/* Top 3 Podium Cards */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                                  {top3.map((s: any, idx: number) => {
                                    const medals = ['🥇', '🥈', '🥉']
                                    const medalBorders = [
                                      'border-yellow-500/40 bg-yellow-500/5',
                                      'border-slate-300/40 bg-slate-300/5',
                                      'border-amber-700/40 bg-amber-700/5'
                                    ]
                                    return (
                                      <div 
                                        key={s.userId}
                                        className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${medalBorders[idx] || 'border-border/60 bg-muted/20'}`}
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span className="text-sm shrink-0">{medals[idx] || `#${idx + 1}`}</span>
                                          <span className="text-[11px] font-bold text-foreground truncate">{s.username}</span>
                                        </div>
                                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black shrink-0 px-1.5 py-0">
                                          {s.score}%
                                        </Badge>
                                      </div>
                                    )
                                  })}
                                </div>

                                {/* Expand full leaderboard if > 3 */}
                                {standings.length > 3 && (
                                  <div className="pt-1">
                                    <button
                                      type="button"
                                      onClick={() => toggleExpandStandings(c.id)}
                                      className="text-[10px] text-muted-foreground hover:text-primary flex items-center gap-1 font-semibold cursor-pointer transition-colors"
                                    >
                                      <ChevronDown className={`w-3 h-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                      {isExpanded ? 'Hide remaining standings' : `Show all ${standings.length} participants`}
                                    </button>

                                    {isExpanded && (
                                      <div className="mt-2 space-y-1 border-t border-border/40 pt-2">
                                        {standings.slice(3).map((s: any, idx: number) => (
                                          <div key={s.userId} className="flex items-center justify-between text-[10px] px-2 py-1 bg-background/50 rounded-md">
                                            <span className="font-semibold text-muted-foreground">
                                              #{idx + 4} {s.username}
                                            </span>
                                            <span className="font-bold text-foreground">{s.score}%</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="bg-muted/15 border border-dashed border-border/60 rounded-xl p-2.5 text-center">
                                <p className="text-[10px] text-muted-foreground flex items-center justify-center gap-1">
                                  <Medal className="w-3.5 h-3.5 text-muted-foreground/50" />
                                  No scores submitted yet. Solve the quiz now to claim 1st place!
                                </p>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </TabsContent>
              
              {/* Tab 3: Live Polls */}
              <TabsContent value="polls" className="h-full mt-0 focus-visible:outline-none flex flex-col">
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <span className="text-xs font-bold text-muted-foreground">Live Room Polls</span>
                    {canManage && (
                      <Button
                        size="sm"
                        onClick={() => setOpenPollCreator(true)}
                        className="h-6 text-[10px] bg-primary text-primary-foreground font-bold cursor-pointer rounded-lg"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        New Poll
                      </Button>
                    )}
                  </div>

                  {polls.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground flex flex-col items-center justify-center">
                      <Pin className="w-8 h-8 text-muted-foreground/30 mb-2" />
                      <p className="text-xs">No active polls. Create one to collect member opinions!</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {polls.sort((a, b) => (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0)).map((poll: any) => {
                        const totalVotes = poll.votes?.length || 0
                        const myVote = poll.votes?.find((v: any) => v.user_id === currentUserId)
                        
                        return (
                          <div 
                            key={poll.id} 
                            className={`p-4 rounded-2xl border transition-all ${
                              poll.is_pinned 
                                ? 'bg-primary/5 border-primary/30 shadow-sm' 
                                : 'bg-muted/20 border-border/80'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-4 mb-2">
                              <h4 className="text-xs font-bold text-foreground">{poll.question}</h4>
                              <div className="flex items-center gap-1.5">
                                {canManage && (
                                  <button
                                    onClick={() => handleTogglePinPoll(poll.id, poll.is_pinned)}
                                    className={`p-1 hover:bg-white/10 rounded cursor-pointer ${poll.is_pinned ? 'text-primary' : 'text-muted-foreground'}`}
                                  >
                                    <Pin className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <span className="text-[9px] bg-muted px-2 py-0.5 rounded-full font-bold text-muted-foreground">
                                  {totalVotes} Votes
                                </span>
                              </div>
                            </div>

                            <div className="space-y-2">
                              {poll.options.map((opt: string, idx: number) => {
                                const optionVotes = poll.votes?.filter((v: any) => v.selected_options?.includes(idx)) || []
                                const pct = totalVotes > 0 ? Math.round((optionVotes.length / totalVotes) * 100) : 0
                                const isSelected = myVote?.selected_options?.includes(idx)

                                return (
                                  <div
                                    key={idx}
                                    onClick={() => handleVoteOnPoll(poll.id, idx)}
                                    className={`relative p-2.5 rounded-xl border flex items-center justify-between overflow-hidden cursor-pointer transition-all hover:bg-white/[0.04] ${
                                      isSelected ? 'border-primary/50' : 'border-border/50 bg-white/[0.01]'
                                    }`}
                                  >
                                    {/* Progress background bar */}
                                    <div
                                      className="absolute left-0 top-0 bottom-0 bg-primary/10 transition-all pointer-events-none"
                                      style={{ width: `${pct}%` }}
                                    />
                                    
                                    <span className="text-xs font-semibold relative z-10">{opt}</span>
                                    <span className="text-xs font-black relative z-10 text-primary">{pct}%</span>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* Tab 4: Interactive Space Tasks */}
              <TabsContent value="daily" className="h-full mt-0 focus-visible:outline-none flex flex-col">
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-border flex-wrap gap-2">
                    <div className="flex items-center gap-1.5">
                      <Target className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs font-bold text-foreground">Interactive Space Tasks</span>
                      <Badge variant="outline" className="text-[9px] py-0 h-4 border-emerald-500/30 bg-emerald-500/10 text-emerald-400 font-bold">
                        {dailyChallenges.length} Goals
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Filter Pills */}
                      <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-lg border border-border/50 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setTaskFilter('all')}
                          className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                            taskFilter === 'all'
                              ? 'bg-card text-foreground font-bold shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          All ({dailyChallenges.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setTaskFilter('in_progress')}
                          className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                            taskFilter === 'in_progress'
                              ? 'bg-card text-foreground font-bold shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          In Progress ({dailyChallenges.filter(c => (c.progress?.find((p: any) => p.user_id === currentUserId)?.progress || 0) < 100).length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setTaskFilter('completed')}
                          className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                            taskFilter === 'completed'
                              ? 'bg-card text-foreground font-bold shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          Completed ({dailyChallenges.filter(c => (c.progress?.find((p: any) => p.user_id === currentUserId)?.progress || 0) >= 100).length})
                        </button>
                      </div>

                      {canManage && (
                        <Button
                          size="sm"
                          onClick={() => setOpenDcCreator(true)}
                          className="h-6 text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer rounded-lg shadow-sm"
                        >
                          <Plus className="w-3.5 h-3.5 mr-1" />
                          Add Task
                        </Button>
                      )}
                    </div>
                  </div>

                  {filteredDailyChallenges.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground flex flex-col items-center justify-center">
                      <Target className="w-8 h-8 text-muted-foreground/30 mb-2" />
                      <p className="text-xs font-medium">
                        {dailyChallenges.length === 0
                          ? 'No active daily tasks yet. Define goals to keep members focused!'
                          : 'No tasks found matching this filter.'}
                      </p>
                      {dailyChallenges.length > 0 && (
                        <Button
                          variant="link"
                          size="sm"
                          onClick={() => setTaskFilter('all')}
                          className="text-xs text-primary mt-1 cursor-pointer"
                        >
                          View all tasks
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {filteredDailyChallenges.map((challenge: any) => {
                        const myProgress = challenge.progress?.find((p: any) => p.user_id === currentUserId)
                        const currentProgressVal = myProgress?.progress || 0
                        const isDone = currentProgressVal >= 100
                        const completedMembers = (challenge.progress || []).filter((p: any) => p.is_completed)

                        const milestones = [
                          { label: '25% Started', val: 25 },
                          { label: '50% Halfway', val: 50 },
                          { label: '75% Refining', val: 75 },
                          { label: '100% Done', val: 100 }
                        ]

                        return (
                          <div 
                            key={challenge.id} 
                            className={`p-4 rounded-2xl border transition-all space-y-3 shadow-sm ${
                              isDone 
                                ? 'bg-gradient-to-br from-emerald-500/5 via-card to-background border-emerald-500/30' 
                                : 'bg-gradient-to-br from-card/90 via-card/50 to-muted/20 border-border/80 hover:border-emerald-500/20'
                            }`}
                          >
                            {/* Task Header */}
                            <div className="flex items-start justify-between gap-4">
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex items-center gap-2">
                                  <h4 className="text-xs font-black text-foreground">{challenge.title}</h4>
                                  {isDone && (
                                    <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[9px] py-0 h-4 font-bold">
                                      ✓ Completed
                                    </Badge>
                                  )}
                                </div>
                                {challenge.description && (
                                  <p className="text-[10px] text-muted-foreground leading-relaxed">{challenge.description}</p>
                                )}
                              </div>
                              <Badge className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20 font-black text-[9px] shrink-0">
                                +{challenge.xp_reward} Coins 🪙
                              </Badge>
                            </div>

                            {/* Progress Visual Bar */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="text-muted-foreground font-semibold flex items-center gap-1">
                                  <Sparkles className="w-3 h-3 text-primary" />
                                  Your Progress
                                </span>
                                <span className={`font-black ${isDone ? 'text-emerald-400' : 'text-primary'}`}>
                                  {currentProgressVal}%
                                </span>
                              </div>
                              <div className="w-full h-2 bg-muted/60 rounded-full overflow-hidden border border-border/40 relative">
                                <div 
                                  className={`h-full transition-all duration-300 rounded-full ${
                                    isDone 
                                      ? 'bg-gradient-to-r from-emerald-500 to-teal-400' 
                                      : 'bg-gradient-to-r from-primary to-indigo-500'
                                  }`}
                                  style={{ width: `${currentProgressVal}%` }}
                                />
                              </div>
                            </div>

                            {/* Milestone Click Buttons */}
                            <div className="space-y-2 pt-1 border-t border-border/40">
                              <div className="flex items-center justify-between">
                                <span className="text-[9px] text-muted-foreground font-bold uppercase tracking-wider">Milestone Stages</span>
                                <span className="text-[9px] text-muted-foreground">Click to update</span>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                {milestones.map((m) => {
                                  const isActive = currentProgressVal >= m.val
                                  return (
                                    <button
                                      key={m.val}
                                      type="button"
                                      onClick={() => handleUpdateTaskMilestone(challenge.id, m.val)}
                                      className={`text-[10px] py-1.5 px-2 rounded-xl font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 active:scale-95 ${
                                        isActive
                                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 shadow-sm'
                                          : 'bg-muted/20 border-border/60 text-muted-foreground hover:bg-muted/40 hover:text-foreground'
                                      }`}
                                    >
                                      {isActive ? <CheckCircle className="w-3 h-3 text-emerald-400" /> : <div className="w-2 h-2 rounded-full bg-border" />}
                                      <span>{m.label}</span>
                                    </button>
                                  )
                                })}
                              </div>
                            </div>

                            {/* Smart Auto-Sync Shortcuts, Quick Complete & Claim Celebration */}
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/30 flex-wrap">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {!isDone && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => handleUpdateTaskMilestone(challenge.id, 100)}
                                    className="h-6 text-[9px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1 shadow-xs"
                                  >
                                    <CheckCircle className="w-3 h-3" />
                                    Mark 100% Done
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleAutoSyncPomodoro(challenge)}
                                  className="h-6 text-[9px] px-2 text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/10 rounded-lg flex items-center gap-1 cursor-pointer"
                                >
                                  <Clock className="w-3 h-3" />
                                  Sync Pomodoro (+25%)
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleAutoSyncBattle(challenge)}
                                  className="h-6 text-[9px] px-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg flex items-center gap-1 cursor-pointer"
                                >
                                  <Swords className="w-3 h-3" />
                                  Sync Quiz Battle
                                </Button>
                              </div>

                              {currentProgressVal === 100 && (
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => handleClaimTaskReward(challenge)}
                                  className="h-6 text-[10px] bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-black hover:opacity-90 px-3 rounded-lg shadow-sm cursor-pointer flex items-center gap-1"
                                >
                                  <Gift className="w-3 h-3" />
                                  Claim +{challenge.xp_reward} 🪙
                                </Button>
                              )}
                            </div>

                            {/* Space Hall of Fame / Completed Members */}
                            {completedMembers.length > 0 && (
                              <div className="bg-muted/15 border border-border/40 rounded-xl px-2.5 py-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
                                <span className="flex items-center gap-1 font-semibold">
                                  <Crown className="w-3 h-3 text-yellow-500" />
                                  {completedMembers.length} space {completedMembers.length === 1 ? 'member' : 'members'} completed today!
                                </span>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </TabsContent>


              {/* Tab 5: Drive Resources Library */}
              <TabsContent value="resources" className="h-full mt-0 focus-visible:outline-none flex flex-col">
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-border flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-muted-foreground">Google Drive Attachments</span>
                      <Badge variant="outline" className="text-[9px] py-0 h-4 border-amber-500/30 bg-amber-500/10 text-amber-400 font-bold">
                        {resources.length} Files
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2">
                      {resources.length > 0 && (
                        <div className="relative w-36 sm:w-48">
                          <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            value={resourceSearch}
                            onChange={(e) => setResourceSearch(e.target.value)}
                            placeholder="Filter resources..."
                            className="h-6 text-[10px] pl-7 pr-6 bg-muted/20 border-border/70 rounded-lg"
                          />
                          {resourceSearch && (
                            <button
                              type="button"
                              onClick={() => setResourceSearch('')}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {canManage && (
                        <Button
                          size="sm"
                          onClick={() => router.push('/drive')}
                          className="h-6 text-[10px] bg-primary text-primary-foreground font-bold cursor-pointer rounded-lg"
                        >
                          Browse Chameleon Drive
                        </Button>
                      )}
                    </div>
                  </div>

                  {filteredResources.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground flex flex-col items-center justify-center">
                      <FolderOpen className="w-8 h-8 text-muted-foreground/30 mb-2" />
                      <p className="text-xs">
                        {resources.length === 0
                          ? 'No Drive files attached. Open Chameleon Drive to link PDFs!'
                          : `No resources match "${resourceSearch}".`}
                      </p>
                      {resources.length > 0 && (
                        <Button
                          variant="link"
                          size="sm"
                          onClick={() => setResourceSearch('')}
                          className="text-xs text-primary mt-1 cursor-pointer"
                        >
                          Clear search
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {filteredResources.map((file: any) => (
                        <div
                          key={file.id}
                          className="p-3 bg-muted/20 border border-border/80 rounded-2xl flex flex-col justify-between gap-3 relative group"
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-red-500/10 flex items-center justify-center shrink-0">
                              <FolderOpen className="w-4 h-4 text-red-500" />
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-foreground truncate">{file.name}</h4>
                              <p className="text-[9px] text-muted-foreground mt-0.5">
                                {file.size ? `${Math.round(Number(file.size) / 1024)} KB` : 'PDF Document'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-2 border-t border-border/40">
                            <Button
                              size="sm"
                              onClick={() => {
                                incrementResourceViews(file.id)
                                setPreviewPdfFile(file)
                              }}
                              className="flex-1 bg-primary text-white hover:bg-primary/95 text-[10px] h-7 rounded-lg cursor-pointer font-bold"
                            >
                              Open Preview
                            </Button>
                            
                            {file.web_view_link && (
                              <a
                                href={file.web_view_link}
                                target="_blank"
                                rel="noreferrer"
                                className="shrink-0 h-7 w-7 rounded-lg border border-border flex items-center justify-center hover:bg-white/5 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                              </a>
                            )}

                            {canManage && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleRemoveResource(file.id)}
                                className="text-red-500 hover:bg-red-500/10 shrink-0 h-7 w-7 p-0 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* Tab 7: Settings Tab */}
              <TabsContent value="settings" className="mt-0 focus-visible:outline-none space-y-4">
                {canManage ? (
                  <>
                    {/* ── Section 1: Pending Join Requests ── */}
                    {members.filter((m: any) => m.status === 'pending').length > 0 && (
                      <div className="p-4 bg-amber-500/5 border border-amber-500/30 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between pb-1 border-b border-amber-500/20">
                          <span className="text-xs font-bold text-amber-500 flex items-center gap-1.5">
                            <AlertCircle className="w-4 h-4" />
                            Pending Join Requests
                          </span>
                          <Badge className="bg-amber-500/20 text-amber-500 border-amber-500/30 text-[10px] font-bold">
                            {members.filter((m: any) => m.status === 'pending').length} Waiting
                          </Badge>
                        </div>
                        <div className="space-y-2">
                          {members
                            .filter((m: any) => m.status === 'pending')
                            .map((m: any) => {
                              const targetId = m.user?.auth_id || m.user_id
                              return (
                                <div key={targetId} className="flex items-center justify-between gap-3 p-2.5 bg-card/60 border border-amber-500/20 rounded-xl">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-full bg-primary/10 border border-border flex items-center justify-center overflow-hidden shrink-0">
                                      {m.user?.profile_image
                                        ? <img src={m.user.profile_image} alt={m.user.username} className="w-full h-full object-cover" />
                                        : <span className="text-[10px] font-bold text-muted-foreground">{(m.user?.username || 'S').substring(0, 1).toUpperCase()}</span>
                                      }
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-foreground truncate">{m.user?.username || 'Unknown'}</p>
                                      <p className="text-[9px] text-muted-foreground truncate">{m.user?.specialization || 'Student'}</p>
                                    </div>
                                  </div>
                                  <div className="flex gap-1.5 shrink-0">
                                    <Button
                                      size="sm"
                                      onClick={() => handleApprove(targetId)}
                                      className="h-7 px-2.5 text-[10px] bg-green-500 hover:bg-green-600 text-white font-bold cursor-pointer rounded-lg"
                                    >
                                      <UserCheck className="w-3 h-3 mr-1" /> Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="destructive"
                                      onClick={() => handleReject(targetId)}
                                      className="h-7 px-2.5 text-[10px] font-bold cursor-pointer rounded-lg"
                                    >
                                      Reject
                                    </Button>
                                  </div>
                                </div>
                              )
                            })}
                        </div>
                      </div>
                    )}

                    {/* ── Section 2: Active Members Management ── */}
                    <div className="p-4 bg-muted/20 border border-border/80 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between pb-1 border-b border-border">
                        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-primary" />
                          Members & Role Management
                        </span>
                        <span className="text-[10px] text-muted-foreground font-semibold">
                          {members.filter((m: any) => m.status === 'approved').length} Active Members
                        </span>
                      </div>
                      
                      <div className="space-y-2 max-h-64 overflow-y-auto ss-chat-scrollbar pr-1">
                        {members
                          .filter((m: any) => m.status === 'approved')
                          .map((m: any) => {
                            const memberId = m.user?.auth_id || m.user_id
                            const isSelf = memberId === currentUserId
                            const isMemberCreator = m.role === 'creator'
                            const isMemberAdmin = m.role === 'admin'
                            
                            return (
                              <div key={memberId} className="flex items-center justify-between gap-2 p-2.5 bg-card/60 border border-border/80 rounded-xl hover:border-primary/20 transition-all">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-full bg-primary/10 border border-border flex items-center justify-center overflow-hidden shrink-0">
                                    {m.user?.profile_image
                                      ? <img src={m.user?.profile_image} alt={m.user?.username} className="w-full h-full object-cover" />
                                      : <span className="text-[10px] font-bold text-muted-foreground">{(m.user?.username || 'S').substring(0, 1).toUpperCase()}</span>
                                    }
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-foreground truncate flex items-center gap-1.5">
                                      <span className="truncate">{m.user?.username || 'Unknown'}</span>
                                      {isMemberCreator && (
                                        <Badge className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20 text-[8px] h-4 py-0 px-1 font-bold flex items-center gap-0.5">
                                          <Crown className="w-2.5 h-2.5" /> Owner
                                        </Badge>
                                      )}
                                      {isMemberAdmin && !isMemberCreator && (
                                        <Badge className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-[8px] h-4 py-0 px-1 font-bold flex items-center gap-0.5">
                                          <Shield className="w-2.5 h-2.5" /> Admin
                                        </Badge>
                                      )}
                                      {isSelf && (
                                        <span className="text-[9px] text-muted-foreground font-medium">(You)</span>
                                      )}
                                    </p>
                                    <p className="text-[9px] text-muted-foreground truncate">{m.user?.specialization || 'Member'}</p>
                                  </div>
                                </div>

                                {!isSelf && !isMemberCreator && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {isOwner && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        title={isMemberAdmin ? 'Demote to Member' : 'Promote to Admin'}
                                        onClick={() => {
                                          setPendingActionUser(m)
                                          setPendingPromoteRole(isMemberAdmin ? 'member' : 'admin')
                                          setShowPromoteDialog(true)
                                        }}
                                        className={`h-7 px-2 text-[10px] border-border cursor-pointer transition-colors ${
                                          isMemberAdmin 
                                            ? 'text-orange-400 hover:bg-orange-500/10 hover:border-orange-500/30' 
                                            : 'text-blue-400 hover:bg-blue-500/10 hover:border-blue-500/30'
                                        }`}
                                      >
                                        {isMemberAdmin ? <ShieldOff className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
                                      </Button>
                                    )}
                                    <Button
                                      size="sm"
                                      variant="destructive"
                                      title="Remove Member"
                                      onClick={() => {
                                        setPendingActionUser(m)
                                        setShowRemoveDialog(true)
                                      }}
                                      className="h-7 px-2 text-[10px] cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </Button>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                      </div>
                    </div>

                    {/* ── Section 3: Space Settings Form ── */}
                    <div className="p-4 bg-muted/20 border border-border/80 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between pb-1 border-b border-border">
                        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Settings className="w-4 h-4 text-primary" />
                          Space Configuration
                        </span>
                      </div>
                      
                      <form onSubmit={handleSaveSettings} className="space-y-3">
                        <div className="space-y-1.5">
                          <label htmlFor="settings-name" className="text-xs font-semibold text-muted-foreground">Space Name</label>
                          <Input
                            id="settings-name"
                            value={settingsName}
                            onChange={e => setSettingsName(e.target.value)}
                            className="bg-card border-border text-xs rounded-xl"
                            disabled={isSavingSettings || isPending}
                            maxLength={60}
                          />
                        </div>
                        
                        <div className="space-y-1.5">
                          <label htmlFor="settings-desc" className="text-xs font-semibold text-muted-foreground">Description</label>
                          <Textarea
                            id="settings-desc"
                            value={settingsDesc}
                            onChange={e => setSettingsDesc(e.target.value)}
                            className="bg-card border-border text-xs min-h-[70px] rounded-xl resize-none"
                            disabled={isSavingSettings || isPending}
                            maxLength={180}
                          />
                        </div>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <label htmlFor="settings-visibility" className="text-xs font-semibold text-muted-foreground">Visibility</label>
                            <select
                              id="settings-visibility"
                              value={settingsVisibility}
                              onChange={e => setSettingsVisibility(e.target.value)}
                              className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                              disabled={isSavingSettings || isPending}
                            >
                              <option value="public">Public Space</option>
                              <option value="private">Private Space</option>
                            </select>
                          </div>
                          
                          <div className="space-y-1.5">
                            <label htmlFor="settings-approval" className="text-xs font-semibold text-muted-foreground">Join Permission</label>
                            <select
                              id="settings-approval"
                              value={settingsJoinApproval}
                              onChange={e => setSettingsJoinApproval(e.target.value)}
                              className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                              disabled={isSavingSettings || isPending}
                            >
                              <option value="immediate">Immediate Access</option>
                              <option value="requires_approval">Requires Approval</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="checkbox"
                            id="settings-admins-only"
                            checked={settingsOnlyAdminsChat}
                            onChange={e => setSettingsOnlyAdminsChat(e.target.checked)}
                            className="w-4 h-4 rounded border-border text-primary bg-card focus:ring-primary cursor-pointer"
                            disabled={isSavingSettings || isPending}
                          />
                          <label htmlFor="settings-admins-only" className="text-xs font-medium text-muted-foreground cursor-pointer select-none">
                            Only admins can send messages in chat
                          </label>
                        </div>

                        <div className="pt-2 flex justify-end">
                          <Button
                            type="submit"
                            disabled={isSavingSettings || isPending}
                            size="sm"
                            className="bg-primary text-primary-foreground text-xs font-semibold cursor-pointer rounded-xl h-8 px-4"
                          >
                            {isSavingSettings ? 'Saving Settings...' : 'Save Changes'}
                          </Button>
                        </div>
                      </form>
                    </div>

                    {/* ── Section 4: Share & Invite Link ── */}
                    <div className="p-4 bg-muted/20 border border-border/80 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between pb-1 border-b border-border">
                        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Share2 className="w-4 h-4 text-primary" />
                          Share & Invite Link
                        </span>
                        <span className="text-[10px] text-muted-foreground font-medium">Direct URL</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          readOnly
                          value={typeof window !== 'undefined' ? window.location.href : `https://chameleon-nu.vercel.app/study-spaces/${roomId}`}
                          className="bg-card border-border text-xs rounded-xl text-muted-foreground select-all h-8"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleCopyLink}
                          className="h-8 px-3 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shrink-0 rounded-xl cursor-pointer flex items-center gap-1.5"
                        >
                          {copiedLink ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-300" />
                              <span>Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* ── Section 5: Danger Zone ── */}
                    <div className="p-4 bg-rose-500/5 border border-rose-500/20 rounded-2xl space-y-3">
                      <span className="text-xs font-bold text-rose-500 flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4" />
                        Danger Zone
                      </span>
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setShowLeaveDialog(true)}
                          disabled={isPending}
                          size="sm"
                          className="text-xs font-semibold cursor-pointer border-rose-500/30 text-rose-400 hover:bg-rose-500/10 rounded-xl h-8"
                        >
                          <LogOut className="w-3.5 h-3.5 mr-1" /> Leave Study Space
                        </Button>
                        
                        {isOwner && (
                          <Button
                            type="button"
                            variant="destructive"
                            onClick={() => setShowDeleteDialog(true)}
                            disabled={isPending}
                            size="sm"
                            className="text-xs font-semibold cursor-pointer rounded-xl h-8"
                          >
                            <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete Study Space
                          </Button>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-4">
                    <Card className="bg-muted/20 border-border rounded-2xl overflow-hidden">
                      <CardHeader className="p-4 border-b border-border/60">
                        <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Space Information</CardTitle>
                      </CardHeader>
                      <CardContent className="p-4 space-y-3 text-xs">
                        <div>
                          <span className="text-muted-foreground block font-medium">Name:</span>
                          <span className="font-semibold text-foreground">{room.name}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block font-medium">Description:</span>
                          <span className="text-foreground">{room.description || 'No description provided.'}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/40">
                          <div>
                            <span className="text-[10px] text-muted-foreground block font-medium">Visibility:</span>
                            <span className="font-semibold text-foreground uppercase text-[9px]">{room.visibility || 'public'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block font-medium">Join setting:</span>
                            <span className="font-semibold text-foreground uppercase text-[9px]">{room.join_approval === 'requires_approval' ? 'Approval Req.' : 'Immediate'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-muted-foreground block font-medium">Chat Restriction:</span>
                            <span className="font-semibold text-foreground uppercase text-[9px]">{room.only_admins_can_send_messages ? 'Admins Only' : 'Everyone'}</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Share Space for regular members */}
                    <div className="p-4 bg-muted/20 border border-border/80 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between pb-1 border-b border-border">
                        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Share2 className="w-4 h-4 text-primary" />
                          Share Study Space
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          readOnly
                          value={typeof window !== 'undefined' ? window.location.href : `https://chameleon-nu.vercel.app/study-spaces/${roomId}`}
                          className="bg-card border-border text-xs rounded-xl text-muted-foreground select-all h-8"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleCopyLink}
                          className="h-8 px-3 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shrink-0 rounded-xl cursor-pointer flex items-center gap-1.5"
                        >
                          {copiedLink ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-300" />
                              <span>Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                    
                    <div className="p-4 bg-rose-500/5 border border-rose-500/20 rounded-2xl flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-foreground">Leave this Study Space</p>
                        <p className="text-[10px] text-muted-foreground">You can rejoin later if the space is public.</p>
                      </div>
                      <Button 
                        type="button"
                        variant="destructive"
                        onClick={() => setShowLeaveDialog(true)}
                        disabled={isPending}
                        size="sm"
                        className="text-xs font-semibold cursor-pointer rounded-xl h-8"
                      >
                        <LogOut className="w-3.5 h-3.5 mr-1" /> Leave Space
                      </Button>
                    </div>
                  </div>
                )}
              </TabsContent>
            </CardContent>
          </Tabs>
        </Card>
      </motion.div>
    </div>

      {/* --- LIVE POLL CREATOR DIALOG --- */}
      <Dialog open={openPollCreator} onOpenChange={setOpenPollCreator}>
        <DialogContent className="bg-card border-border shadow-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Create Room Poll</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">Poll Question</label>
              <Input
                placeholder="What do you think about...?"
                value={pollQuestion}
                onChange={e => setPollQuestion(e.target.value)}
                className="bg-muted/30 border-border text-xs"
              />
            </div>
            
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground block">Options</label>
              {pollOptions.map((opt, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    placeholder={`Option ${i + 1}`}
                    value={opt}
                    onChange={e => {
                      const next = [...pollOptions]
                      next[i] = e.target.value
                      setPollOptions(next)
                    }}
                    className="bg-muted/30 border-border text-xs flex-1"
                  />
                  {pollOptions.length > 2 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setPollOptions(pollOptions.filter((_, idx) => idx !== i))}
                      className="text-red-500 px-2 cursor-pointer"
                    >
                      Remove
                    </Button>
                  )}
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPollOptions([...pollOptions, ''])}
                className="text-[10px] cursor-pointer mt-1"
              >
                + Add Option
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="multi-choice-check"
                checked={pollMultiChoice}
                onChange={e => setPollMultiChoice(e.target.checked)}
                className="rounded border-border text-primary focus:ring-primary h-4 w-4 bg-card"
              />
              <label htmlFor="multi-choice-check" className="text-xs text-muted-foreground font-semibold">
                Multiple Choice (Allow voting for multiple options)
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenPollCreator(false)}>Cancel</Button>
            <Button onClick={handleCreatePoll} className="bg-primary text-white hover:bg-primary/90 font-semibold text-xs">Create Poll</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- DAILY CHALLENGE CREATOR DIALOG --- */}
      <Dialog open={openDcCreator} onOpenChange={setOpenDcCreator}>
        <DialogContent className="bg-card border-border shadow-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Add Daily Space Task</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">Task Title</label>
              <Input
                placeholder="Study 30 Minutes today"
                value={dcTitle}
                onChange={e => setDcTitle(e.target.value)}
                className="bg-muted/30 border-border text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">Description</label>
              <Textarea
                placeholder="Log at least 30 mins inside active sessions..."
                value={dcDesc}
                onChange={e => setDcDesc(e.target.value)}
                className="bg-muted/30 border-border text-xs min-h-[60px]"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenDcCreator(false)}>Cancel</Button>
            <Button onClick={handleCreateDailyChallenge} className="bg-primary text-white hover:bg-primary/90 font-semibold text-xs">Create Task</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- INLINE CHAT QUIZ CREATOR DIALOG --- */}
      <Dialog open={openQuizCreator} onOpenChange={setOpenQuizCreator}>
        <DialogContent className="bg-card border-border shadow-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Add Live Chat Quiz</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">Quiz Question</label>
              <Input
                placeholder="What is the derivative of x^2?"
                value={quizQuestion}
                onChange={e => setQuizQuestion(e.target.value)}
                className="bg-muted/30 border-border text-xs"
              />
            </div>
            
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground block">Options</label>
              {quizOptions.map((opt, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <Input
                    placeholder={`Choice ${i + 1}`}
                    value={opt}
                    onChange={e => {
                      const next = [...quizOptions]
                      next[i] = e.target.value
                      setQuizOptions(next)
                    }}
                    className="bg-muted/30 border-border text-xs flex-1 animate-notif-modal-enter"
                  />
                  <input
                    type="radio"
                    name="correct-choice-radio"
                    checked={quizAnswer !== '' && quizAnswer === opt}
                    onChange={() => setQuizAnswer(opt)}
                    className="h-4 w-4 text-primary focus:ring-primary bg-card"
                    title="Mark as correct answer"
                  />
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenQuizCreator(false)}>Cancel</Button>
            <Button onClick={handleCreateChatQuiz} className="bg-primary text-white hover:bg-primary/90 font-semibold text-xs">Post Quiz</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- PDF VIEWER MODAL PREVIEW --- */}
      <Dialog open={!!previewPdfFile} onOpenChange={(open) => {
        if (!open) setPreviewPdfFile(null)
      }}>
        <DialogContent className="max-w-4xl h-[85vh] bg-background/95 backdrop-blur-xl border-border p-4 flex flex-col" data-lenis-prevent>
          <DialogHeader className="shrink-0 pb-2 border-b border-border">
            <DialogTitle className="text-sm font-bold text-foreground">
              PDF Previewer
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-hidden min-h-0 pt-3">
            {previewPdfFile && (
              <PDFViewer
                initialUrl={`/api/google-drive/download?fileId=${previewPdfFile.file_id}&authId=${currentUserId}`}
                fileName={previewPdfFile.name}
                driveFileId={previewPdfFile.file_id}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* 3. Preexisting Dialog Modals (Moderation & Confirmations) */}
      
      {/* Leave Space Verification Dialog */}
      <Dialog open={showLeaveDialog} onOpenChange={(open) => {
        setShowLeaveDialog(open)
        if (!open) setConfirmLeave(false)
      }}>
        <DialogContent className="bg-card border-border shadow-2xl max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-red-500">
              <LogOut className="w-5 h-5" />
              Leave Study Space
            </DialogTitle>
            <DialogDescription className="text-xs mt-1 text-muted-foreground">
              Are you sure you want to leave this study space? You will lose access to the shared scratchpad and chat history.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 flex items-start gap-2.5">
            <input 
              type="checkbox"
              id="confirm-leave-checkbox"
              checked={confirmLeave}
              onChange={e => setConfirmLeave(e.target.checked)}
              className="rounded border-border text-red-500 focus:ring-red-500 h-4 w-4 mt-0.5 cursor-pointer bg-muted/40"
            />
            <label htmlFor="confirm-leave-checkbox" className="text-xs text-foreground font-medium cursor-pointer select-none leading-relaxed">
              I understand that I am leaving "{room.name}" and confirm I want to proceed.
            </label>
          </div>
          <DialogFooter className="gap-2">
            <Button 
              variant="outline" 
              onClick={() => {
                setShowLeaveDialog(false)
                setConfirmLeave(false)
              }}
              className="border-border hover:bg-muted text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button 
              variant="destructive"
              onClick={performLeave}
              disabled={!confirmLeave || isPending}
              className="text-xs font-semibold cursor-pointer"
            >
              {isPending ? 'Leaving...' : 'Confirm & Leave'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* User Profile Inspection Dialog */}
      <Dialog open={showProfileModal} onOpenChange={setShowProfileModal}>
        <DialogContent className="bg-card border-border shadow-2xl max-w-sm">
          {selectedProfile && (
            <>
              <DialogHeader>
                <div className="flex flex-col items-center text-center space-y-3 pb-2 border-b border-border">
                  <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center overflow-hidden">
                    {selectedProfile.profile_image ? (
                      <img src={selectedProfile.profile_image} alt={selectedProfile.username} className="w-full h-full object-cover" />
                    ) : (
                      <Users className="w-8 h-8 text-primary" />
                    )}
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-bold">{selectedProfile.username}</DialogTitle>
                    <Badge variant="secondary" className="text-[10px] mt-1 bg-primary/10 text-primary border-primary/20">
                      Student Account
                    </Badge>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-3 py-2 text-xs leading-relaxed">
                <div className="flex justify-between border-b border-border/40 pb-1.5">
                  <span className="text-muted-foreground font-medium">Specialization:</span>
                  <span className="font-semibold text-foreground">{selectedProfile.specialization || 'General'}</span>
                </div>
                <div className="flex justify-between border-b border-border/40 pb-1.5">
                  <span className="text-muted-foreground font-medium">Academic Level:</span>
                  <span className="font-semibold text-indigo-400">Level {selectedProfile.current_level || 1}</span>
                </div>
                <div className="flex justify-between border-b border-border/40 pb-1.5">
                  <span className="text-muted-foreground font-medium">Email Address:</span>
                  <span className="font-semibold text-foreground break-all">{selectedProfile.email || 'N/A'}</span>
                </div>
                {(selectedProfile.auth_id === currentUserId || currentMember?.role === 'admin' || currentMember?.role === 'creator') && (
                  <div className="flex justify-between border-b border-border/40 pb-1.5">
                    <span className="text-muted-foreground font-medium">Phone Number:</span>
                    <span className="font-semibold text-foreground">{selectedProfile.phone_number || 'N/A'}</span>
                  </div>
                )}
                {selectedProfile.auth_id === currentUserId && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground font-medium">Coins Balance:</span>
                    <span className="font-semibold text-yellow-500">{selectedProfile.coins || 0} Coins</span>
                  </div>
                )}
              </div>
              <DialogFooter className="pt-2">
                <Button 
                  onClick={() => setShowProfileModal(false)}
                  className="w-full bg-muted border-border hover:bg-muted/80 text-foreground cursor-pointer text-xs"
                >
                  Close Profile
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Remove Member Confirmation Dialog */}
      <Dialog open={showRemoveDialog} onOpenChange={(open) => {
        setShowRemoveDialog(open)
        if (!open) setPendingActionUser(null)
      }}>
        <DialogContent className="bg-card border-border shadow-2xl max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-red-500">
              <Trash2 className="w-5 h-5" />
              Remove Member
            </DialogTitle>
            <DialogDescription className="text-xs mt-1 text-muted-foreground leading-relaxed">
              Are you sure you want to remove <span className="font-bold text-foreground">{pendingActionUser?.user?.username || pendingActionUser?.username || 'this member'}</span> from this study space? They will need to rejoin.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-4">
            <Button 
              variant="outline" 
              onClick={() => {
                setShowRemoveDialog(false)
                setPendingActionUser(null)
              }}
              className="border-border hover:bg-muted text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button 
              variant="destructive"
              onClick={() => {
                const targetUserId = pendingActionUser?.user?.auth_id || pendingActionUser?.user_id || pendingActionUser?.auth_id
                if (targetUserId) {
                  handleRemoveMember(targetUserId)
                } else {
                  toast.error('Invalid member selected')
                }
              }}
              disabled={isPending}
              className="text-xs font-semibold cursor-pointer"
            >
              {isPending ? 'Removing...' : 'Confirm Remove'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Study Space Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={(open) => {
        setShowDeleteDialog(open)
        if (!open) setConfirmDeleteText('')
      }}>
        <DialogContent className="bg-card border-border shadow-2xl max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-red-500">
              <AlertCircle className="w-5 h-5" />
              Delete Study Space
            </DialogTitle>
            <DialogDescription className="text-xs mt-1 text-muted-foreground">
              This action is <span className="font-bold text-red-400">irreversible</span>. All messages, challenges, and members data will be permanently deleted.
            </DialogDescription>
          </DialogHeader>
          <div className="py-3 space-y-2">
            <label className="text-xs text-muted-foreground font-medium">
              Type <span className="font-bold text-foreground">DELETE</span> to confirm:
            </label>
            <Input 
              value={confirmDeleteText}
              onChange={e => setConfirmDeleteText(e.target.value)}
              placeholder="Type DELETE"
              className="bg-muted/30 border-border text-xs"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button 
              variant="outline" 
              onClick={() => {
                setShowDeleteDialog(false)
                setConfirmDeleteText('')
              }}
              className="border-border hover:bg-muted text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button 
              variant="destructive"
              onClick={handleDeleteRoom}
              disabled={confirmDeleteText !== 'DELETE' || isPending}
              className="text-xs font-semibold cursor-pointer"
            >
              {isPending ? 'Deleting...' : 'Permanently Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Promote / Demote Confirmation Dialog */}
      <Dialog open={showPromoteDialog} onOpenChange={(open) => {
        setShowPromoteDialog(open)
        if (!open) setPendingActionUser(null)
      }}>
        <DialogContent className="bg-card border-border shadow-2xl max-w-sm">
          <DialogHeader>
            <DialogTitle className={`text-lg font-bold flex items-center gap-2 ${pendingPromoteRole === 'admin' ? 'text-blue-400' : 'text-orange-400'}`}>
              {pendingPromoteRole === 'admin' ? <Shield className="w-5 h-5" /> : <ShieldOff className="w-5 h-5" />}
              {pendingPromoteRole === 'admin' ? 'Promote to Admin' : 'Demote to Member'}
            </DialogTitle>
            <DialogDescription className="text-xs mt-1 text-muted-foreground leading-relaxed">
              {pendingPromoteRole === 'admin' 
                ? <>Are you sure you want to promote <span className="font-bold text-foreground">{pendingActionUser?.user?.username || pendingActionUser?.username || 'this member'}</span> to Admin? They will be able to manage members and space settings.</>
                : <>Are you sure you want to demote <span className="font-bold text-foreground">{pendingActionUser?.user?.username || pendingActionUser?.username || 'this member'}</span> back to a regular Member?</>
              }
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-4">
            <Button 
              variant="outline" 
              onClick={() => {
                setShowPromoteDialog(false)
                setPendingActionUser(null)
              }}
              className="border-border hover:bg-muted text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button 
              onClick={() => {
                const targetUserId = pendingActionUser?.user?.auth_id || pendingActionUser?.user_id || pendingActionUser?.auth_id
                if (targetUserId) {
                  handleToggleRole(targetUserId, pendingPromoteRole)
                } else {
                  toast.error('Invalid member selected')
                }
              }}
              disabled={isPending}
              className={`text-xs font-semibold cursor-pointer text-white ${
                pendingPromoteRole === 'admin' 
                  ? 'bg-blue-500 hover:bg-blue-600' 
                  : 'bg-orange-500 hover:bg-orange-600'
              }`}
            >
              {isPending ? 'Updating...' : 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
