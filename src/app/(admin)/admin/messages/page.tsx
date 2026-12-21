"use client"

import { Fragment, useCallback, useEffect, useRef, useState } from "react"
import { useMessagingUnread } from "@nba/lib/messaging-unread"
import { authClient } from "@nba/lib/auth-client"
import { plainPreview } from "@nba/lib/markdown"
import { MessageComposer, type SendPayload } from "@nba/components/message-composer"
import { ConversationExportButton } from "@nba/components/conversation-export"
import { ChatMessage, type ChatMessageData, type QuotedRef } from "@nba/components/chat-message"
import { Card, CardContent, Input, Button, Avatar, AvatarFallback, Badge, Dialog, DialogContent, DialogHeader, DialogTitle, Page, PageHeader } from "@nba/design-system"
import { MessageSquare, Loader2, Search, Plus, X, Circle, Send, ShieldAlert, Users } from "lucide-react"
import { toast } from "sonner"

interface Other {
  id: string
  name: string
  email: string
}

interface Conversation {
  id: string
  type: string
  title: string | null
  isGroup: boolean
  other: Other | null
  participants: Participant[]
  lastMessage: { id: string; type: string; content: string; senderId: string; createdAt: string } | null
  unreadCount: number
  updatedAt: string
}

interface Participant {
  id: string
  name: string
  email: string
  role: string
}

interface Member {
  id: string
  name: string
  email: string
}

function formatDay(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  if (d.toDateString() === today.toDateString()) return "Aujourd'hui"
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })
}
function initials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()
}

function conversationLabel(c: Conversation): string {
  if (c.isGroup) return c.title?.trim() || "Groupe"
  return c.other?.name ?? "Inconnu"
}

type ScrollIntent = "none" | "bottom" | "keep"

export default function AdminMessagesPage() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessageData[]>([])
  const [firstUnreadId, setFirstUnreadId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [query, setQuery] = useState("")
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [members, setMembers] = useState<Member[]>([])
  const [searching, setSearching] = useState(false)
  const [newText, setNewText] = useState("")
  const [selectedMember, setSelectedMember] = useState<Member | null>(null)
  const [pickerMode, setPickerMode] = useState<"direct" | "group">("direct")
  const [groupTitle, setGroupTitle] = useState("")
  const [groupMembers, setGroupMembers] = useState<Member[]>([])
  const [groupInfoOpen, setGroupInfoOpen] = useState(false)
  const [addQuery, setAddQuery] = useState("")
  const [addResults, setAddResults] = useState<Member[]>([])
  const [peerTyping, setPeerTyping] = useState(false)
  const [quoted, setQuoted] = useState<QuotedRef | null>(null)
  const [composerQuoted, setComposerQuoted] = useState<{ id: string; senderName: string; preview: string } | null>(null)
  const [hiddenForMe, setHiddenForMe] = useState<Set<string>>(new Set())
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set())
  const scrollRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLDivElement>(null)
  const peerTypingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scrollIntentRef = useRef<ScrollIntent>("none")
  const prevScrollRef = useRef<{ top: number; height: number }>({ top: 0, height: 0 })
  const loadingOlderRef = useRef(false)
  const { data: sessionData } = authClient.useSession()
  const myId = sessionData?.user?.id ?? ""

  const { subscribe, emit, status, setActiveConversation, clearConversation, syncFromServer, setOnConnect } = useMessagingUnread()

  const selectedIdRef = useRef<string | null>(null)
  const selectedOtherRef = useRef<Other | null>(null)
  useEffect(() => {
    selectedIdRef.current = selectedId
    selectedOtherRef.current = conversations.find((c) => c.id === selectedId)?.other ?? null
  }, [selectedId, conversations])

  const filteredConversations = conversations.filter((c) => {
    if (unreadOnly && c.unreadCount === 0) return false
    if (!query.trim()) return true
    const q = query.trim().toLowerCase()
    return (
      c.other?.name?.toLowerCase().includes(q) ||
      c.other?.email?.toLowerCase().includes(q) ||
      c.title?.toLowerCase().includes(q) ||
      c.participants?.some((p) => p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q))
    )
  })

  const loadConversations = useCallback(async () => {
    const res = await fetch("/api/admin/messages")
    if (res.ok) {
      const data = await res.json()
      const convs = Array.isArray(data.conversations) ? data.conversations : []
      setConversations(convs)
      syncFromServer(convs)
    }
  }, [syncFromServer])

  const openConversation = useCallback(async (id: string) => {
    setSelectedId(id)
    setPeerTyping(false)
    setMessages([])
    setFirstUnreadId(null)
    setHiddenForMe(new Set())
    setQuoted(null)
    setComposerQuoted(null)
    setActiveConversation(id)
    clearConversation(id)
    const res = await fetch(`/api/admin/messages/${id}`)
    if (res.ok) {
      const data = await res.json()
      setMessages(Array.isArray(data.messages) ? data.messages : [])
      setHasMore(!!data.hasMore)
      setFirstUnreadId(data.firstUnreadId ?? null)
      scrollIntentRef.current = "bottom"
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)))
    }
  }, [setActiveConversation, clearConversation])

  useEffect(() => {
    setOnConnect(() => {
      loadConversations()
      if (selectedIdRef.current) openConversation(selectedIdRef.current)
    })
    return () => setOnConnect(null)
  }, [loadConversations, openConversation, setOnConnect])

  const loadOlder = useCallback(async () => {
    const id = selectedIdRef.current
    if (!id || loadingOlderRef.current || !hasMore) return
    const el = scrollRef.current
    if (!el || messages.length === 0) return
    const oldest = messages[0]
    loadingOlderRef.current = true
    setLoadingOlder(true)
    prevScrollRef.current = { top: el.scrollTop, height: el.scrollHeight }
    scrollIntentRef.current = "keep"
    const res = await fetch(`/api/admin/messages/${id}?before=${encodeURIComponent(oldest.createdAt)}`)
    if (res.ok) {
      const data = await res.json()
      const older = Array.isArray(data.messages) ? data.messages : []
      setMessages((prev) => [...older, ...prev])
      setHasMore(!!data.hasMore)
    }
    loadingOlderRef.current = false
    setLoadingOlder(false)
  }, [hasMore, messages])

  const appendMessage = useCallback((msg: ChatMessageData) => {
    const el = scrollRef.current
    const nearBottom = !!el && el.scrollHeight - el.scrollTop - el.clientHeight < 120
    setMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev
      return [...prev, msg]
    })
    scrollIntentRef.current = nearBottom ? "bottom" : "none"
  }, [])

  const handleSend = useCallback(
    async (payload: SendPayload) => {
      if (!selectedId || sending) return
      const { type, content, attachment, quotedMessageId } = payload
      const tempId = `temp-${Date.now()}`
      const optimistic: ChatMessageData = {
        id: tempId,
        conversationId: selectedId,
        senderId: myId,
        senderName: "Vous",
        type,
        content,
        attachmentUrl: attachment?.url ?? null,
        attachmentMime: attachment?.mime ?? null,
        attachmentName: attachment?.name ?? null,
        attachmentSize: attachment?.size ?? null,
        readAt: null,
        editedAt: null,
        deletedAt: null,
        quotedMessageId: quotedMessageId ?? null,
        quoted: quoted
          ? { id: quoted.id, senderName: quoted.senderName, content: quoted.content, type: quoted.type, attachmentMime: quoted.attachmentMime }
          : null,
        reactions: [],
        createdAt: new Date().toISOString(),
      }
      appendMessage(optimistic)
      scrollIntentRef.current = "bottom"
      if (selectedOtherRef.current) {
        emit("typing", { to: selectedOtherRef.current.id, conversationId: selectedId, typing: false })
      }
      setSending(true)
      const res = await fetch(`/api/admin/messages/${selectedId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, content, attachment: attachment ?? undefined, quotedMessageId: quotedMessageId ?? undefined }),
      })
      setSending(false)
      if (res.ok) {
        const data = await res.json()
        setMessages((prev) => prev.map((m) => (m.id === tempId ? data.message : m)))
        setQuoted(null)
        setComposerQuoted(null)
        loadConversations()
      } else {
        setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, sendFailed: true } : m)))
        toast.error("Échec de l'envoi du message. Clique sur Réessayer.")
      }
    },
    // eslint-disable-next-line react-hooks/preserve-manual-memoization
    [selectedId, sending, myId, emit, appendMessage, loadConversations, quoted],
  )

  const handleRetry = useCallback(
    async (msg: ChatMessageData) => {
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, sendFailed: false } : m)))
      setSending(true)
      const res = await fetch(`/api/admin/messages/${msg.conversationId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: msg.type, content: msg.content, attachment: msg.attachmentUrl ? { url: msg.attachmentUrl, mime: msg.attachmentMime, name: msg.attachmentName, size: msg.attachmentSize } : undefined, quotedMessageId: msg.quotedMessageId ?? undefined }),
      })
      setSending(false)
      if (res.ok) {
        const data = await res.json()
        setMessages((prev) => prev.map((m) => (m.id === msg.id && data.message ? data.message : m)))
        loadConversations()
      } else {
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, sendFailed: true } : m)))
        toast.error("Échec de l'envoi. Réessaie.")
      }
    },
    [setSending, loadConversations],
  )

  const handleTyping = useCallback(
    (typing: boolean) => {
      const other = selectedOtherRef.current
      const convId = selectedIdRef.current
      if (other) emit("typing", { to: other.id, conversationId: convId, typing })
    },
    [emit],
  )

  const startConversation = useCallback(
    async (memberId: string) => {
      if (!newText.trim()) return
      const res = await fetch("/api/admin/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, content: newText.trim() }),
      })
      if (res.ok) {
        const data = await res.json()
        setPickerOpen(false)
        setNewText("")
        setSearch("")
        setMembers([])
        setSelectedMember(null)
        await loadConversations()
        openConversation(data.conversationId)
      }
    },
    // eslint-disable-next-line react-hooks/preserve-manual-memoization
    [newText, loadConversations, openConversation],
  )

  const resetPicker = useCallback(() => {
    setPickerOpen(false)
    setNewText("")
    setSearch("")
    setMembers([])
    setSelectedMember(null)
    setPickerMode("direct")
    setGroupTitle("")
    setGroupMembers([])
  }, [])

  const startGroup = useCallback(async () => {
    if (!groupTitle.trim() || groupMembers.length === 0) return
    const res = await fetch("/api/admin/messages/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: groupTitle.trim(),
        participantIds: groupMembers.map((m) => m.id),
        content: newText.trim(),
      }),
    })
    if (res.ok) {
      const data = await res.json()
      resetPicker()
      await loadConversations()
      openConversation(data.conversationId)
    } else {
      const data = await res.json().catch(() => ({}))
      toast.error(data.error ?? "Impossible de créer le groupe.")
    }
  }, [groupTitle, groupMembers, newText, resetPicker, loadConversations, openConversation])

  const addGroupParticipant = useCallback(
    async (userId: string) => {
      if (!selectedIdRef.current) return
      const res = await fetch(`/api/admin/messages/${selectedIdRef.current}/participants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userIds: [userId] }),
      })
      if (res.ok) {
        setAddQuery("")
        setAddResults([])
        await loadConversations()
        toast.success("Participant ajouté")
      } else {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error ?? "Impossible d'ajouter ce participant.")
      }
    },
    [loadConversations],
  )

  const removeGroupParticipant = useCallback(
    async (userId: string) => {
      if (!selectedIdRef.current) return
      const res = await fetch(`/api/admin/messages/${selectedIdRef.current}/participants`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      })
      if (res.ok) {
        if (userId === myId) {
          setGroupInfoOpen(false)
          setSelectedId(null)
        }
        await loadConversations()
        toast.success(userId === myId ? "Tu as quitté le groupe" : "Participant retiré")
      } else {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error ?? "Impossible de retirer ce participant.")
      }
    },
    [loadConversations, myId],
  )

  const handleQuote = useCallback((m: ChatMessageData) => {
    setQuoted({ id: m.id, senderName: m.senderName, content: m.content, type: m.type, attachmentMime: m.attachmentMime })
    const preview = m.attachmentMime?.startsWith("image/")
      ? "🖼️ Image"
      : m.attachmentMime?.startsWith("video/")
        ? "🎥 Vidéo"
        : m.attachmentMime
          ? "📄 Document"
          : plainPreview(m.content)
    setComposerQuoted({ id: m.id, senderName: m.senderName, preview })
    requestAnimationFrame(() => composerRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }))
  }, [])

  const handleReact = useCallback(async (messageId: string, emoji: string | null) => {
    const current = messages.find((m) => m.id === messageId)
    const mine = current?.reactions.find((r) => r.userId === myId)?.emoji ?? null
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m
        const others = m.reactions.filter((r) => r.userId !== myId)
        const next = emoji && emoji !== mine ? [...others, { userId: myId, emoji }] : others
        return { ...m, reactions: next }
      }),
    )
    const id = selectedIdRef.current
    if (!id) return
    await fetch(`/api/admin/messages/${id}/${messageId}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji }),
    })
  }, [messages, myId])

  const handleEdit = useCallback(async (messageId: string, content: string) => {
    const id = selectedIdRef.current
    if (!id) return
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content, editedAt: new Date().toISOString() } : m)))
    await fetch(`/api/admin/messages/${id}/${messageId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    })
  }, [])

  const handleDelete = useCallback(async (messageId: string, forEveryone: boolean) => {
    if (forEveryone) {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, deletedAt: new Date().toISOString(), content: "" } : m)))
    } else {
      setHiddenForMe((prev) => new Set(prev).add(messageId))
    }
    const id = selectedIdRef.current
    if (!id) return
    await fetch(`/api/admin/messages/${id}/${messageId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ forEveryone }),
    })
  }, [])

  const scrollToMessage = useCallback((messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`)
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
      el.classList.add("ring-2", "ring-primary", "rounded-md")
      setTimeout(() => el.classList.remove("ring-2", "ring-primary", "rounded-md"), 1500)
    }
  }, [])

  const [moderationOpen, setModerationOpen] = useState(false)
  const [reports, setReports] = useState<
    { id: string; messageId: string; conversationId: string; reason: string; messageContent: string; messageSenderName: string; reporterName: string; reporterEmail: string; createdAt: string }[]
  >([])
  const [loadingReports, setLoadingReports] = useState(false)

  const loadReports = useCallback(async () => {
    setLoadingReports(true)
    const res = await fetch("/api/admin/messages/reports")
    if (res.ok) {
      const data = await res.json()
      setReports(data.reports ?? [])
    }
    setLoadingReports(false)
  }, [])

  const handleReport = useCallback(async (messageId: string, reason: string) => {
    const id = selectedIdRef.current
    if (!id) return
    const res = await fetch(`/api/admin/messages/${id}/${messageId}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    })
    if (res.ok) toast.success("Message signalé")
    else toast.error("Impossible de signaler ce message")
  }, [])

  const moderateDelete = useCallback(async (report: (typeof reports)[number]) => {
    const res = await fetch(`/api/admin/messages/${report.conversationId}/${report.messageId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ forEveryone: true }),
    })
    if (res.ok) {
      await fetch(`/api/admin/messages/reports/${report.id}`, { method: "POST" })
      toast.success("Message supprimé et signalement traité")
      loadReports()
    } else {
      toast.error("Échec de la suppression")
    }
  }, [loadReports])

  const resolveReport = useCallback(async (reportId: string) => {
    await fetch(`/api/admin/messages/reports/${reportId}`, { method: "POST" })
    loadReports()
  }, [loadReports])

  useEffect(() => {
    loadConversations().finally(() => setLoading(false))
  }, [loadConversations])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    if (scrollIntentRef.current === "bottom") {
      el.scrollTop = el.scrollHeight
    } else if (scrollIntentRef.current === "keep") {
      el.scrollTop = prevScrollRef.current.top + (el.scrollHeight - prevScrollRef.current.height)
    }
    scrollIntentRef.current = "none"
  }, [messages])

  const onScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    if (el.scrollTop <= 40) loadOlder()
  }, [loadOlder])

  useEffect(() => {
    const offMsg = subscribe<{ type?: string; conversationId: string; message?: ChatMessageData; messageId?: string; content?: string; editedAt?: string; emoji?: string | null; reactions?: { userId: string; emoji: string }[]; forEveryone?: boolean }>("message", (payload) => {
      const { conversationId, type } = payload
      if (conversationId !== selectedIdRef.current) {
        loadConversations()
        return
      }
      if (type === "MESSAGE" && payload.message) {
        appendMessage(payload.message)
      } else if (type === "MESSAGE_REACTION" && payload.messageId) {
        setMessages((prev) => prev.map((m) => (m.id === payload.messageId ? { ...m, reactions: payload.reactions ?? [] } : m)))
      } else if (type === "MESSAGE_UPDATED" && payload.messageId) {
        setMessages((prev) => prev.map((m) => (m.id === payload.messageId ? { ...m, content: payload.content ?? m.content, editedAt: payload.editedAt ?? m.editedAt } : m)))
      } else if (type === "MESSAGE_DELETED" && payload.messageId) {
        setMessages((prev) => prev.map((m) => (m.id === payload.messageId ? { ...m, deletedAt: new Date().toISOString(), content: "" } : m)))
      } else {
        loadConversations()
      }
    })
    const offTyping = subscribe<{ conversationId: string; from: string; typing: boolean }>("typing", (payload) => {
      if (payload.conversationId === selectedIdRef.current && payload.from !== myId && payload.typing) {
        setPeerTyping(true)
        if (peerTypingTimer.current) clearTimeout(peerTypingTimer.current)
        peerTypingTimer.current = setTimeout(() => setPeerTyping(false), 2500)
      }
    })
    const offMsgRead = subscribe<{ conversationId: string; messageIds: string[] }>("message_read", (payload) => {
      if (payload.conversationId !== selectedIdRef.current) return
      const ids = new Set(payload.messageIds)
      const now = new Date().toISOString()
      setMessages((prev) => prev.map((m) => (ids.has(m.id) ? { ...m, readAt: now } : m)))
    })
    const offPresence = subscribe<{ userId: string; online: boolean }>("presence", (payload) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev)
        if (payload.online) next.add(payload.userId)
        else next.delete(payload.userId)
        return next
      })
    })
    const offPresenceInit = subscribe<string[]>("presence:init", (ids) => setOnlineUsers(new Set(ids)))
    return () => {
      offMsg()
      offTyping()
      offMsgRead()
      offPresence()
      offPresenceInit()
    }
  }, [subscribe, appendMessage, loadConversations, myId])

  useEffect(() => {
    if (!search.trim()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMembers([])
      return
    }
    setSearching(true)
    const t = setTimeout(async () => {
      const res = await fetch(`/api/admin/members?q=${encodeURIComponent(search)}&limit=8`)
      if (res.ok) {
        const data = await res.json()
        setMembers(data.members ?? [])
      }
      setSearching(false)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  const selected = conversations.find((c) => c.id === selectedId) ?? null
  const selectedGroup = selected?.isGroup ? selected : null
  const iAmGroupOwner =
    selectedGroup?.participants?.some((p) => p.id === myId && p.role === "OWNER") ?? false

  useEffect(() => {
    if (!addQuery.trim()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAddResults([])
      return
    }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/admin/members?q=${encodeURIComponent(addQuery)}&limit=8`)
      if (res.ok) {
        const data = await res.json()
        setAddResults(data.members ?? [])
      }
    }, 300)
    return () => clearTimeout(t)
  }, [addQuery])

  return (
    <Page gap={4}>
      <PageHeader
        title="Messages"
        description="Discutez directement avec les membres"
        actions={
          <div className="flex items-center gap-3">
            <span
              className={`flex items-center gap-1.5 text-xs ${status === "connected" ? "text-success" : "text-muted-foreground"}`}
            >
              <Circle className={`size-2 ${status === "connected" ? "fill-success" : "fill-muted-foreground"}`} />
              {status === "connected" ? "Temps réel" : "Hors ligne"}
            </span>
            <Button onClick={() => setPickerOpen(true)} className="gap-2">
              <Plus className="size-4" /> Nouveau message
            </Button>
            <Button variant="outline" onClick={() => { setModerationOpen(true); loadReports() }} className="gap-2">
              <ShieldAlert className="size-4" /> Modération
              {reports.length > 0 && (
                <span className="ml-1 rounded-full bg-destructive px-1.5 text-xs text-destructive-foreground">{reports.length}</span>
              )}
            </Button>
          </div>
        }
      />

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className={`grid min-h-[70vh] ${filteredConversations.length > 0 ? "md:grid-cols-[320px_1fr]" : ""}`}>
            <div className="border-r border-border/60 flex flex-col max-h-[70vh]">
              <div className="p-3 border-b border-border/60 space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    placeholder="Rechercher..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="pl-9 bg-background"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={unreadOnly}
                    onChange={(e) => setUnreadOnly(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Non lus uniquement
                </label>
              </div>
              <div className="overflow-y-auto flex-1" role="region" aria-label="Liste des conversations" tabIndex={0}>
                {loading ? (
                  <div className="flex justify-center py-10">
                    <Loader2 className="size-6 animate-spin text-primary" />
                  </div>
                ) : filteredConversations.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-16 text-center px-4">
                    <MessageSquare className="size-8 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">
                      {conversations.length === 0 ? "Aucune conversation." : "Aucun résultat."}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)} className="mt-2 gap-1.5">
                      <Plus className="size-4" /> Démarrer
                    </Button>
                  </div>
                ) : (
                  filteredConversations.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => openConversation(c.id)}
                      className={`w-full flex items-center gap-3 px-3 py-3 text-left border-b border-border/40 transition-colors ${
                        c.id === selectedId ? "bg-primary/10" : "hover:bg-muted/50"
                      }`}
                    >
                      <div className="relative shrink-0">
                        <Avatar className="size-10">
                          <AvatarFallback>{initials(conversationLabel(c))}</AvatarFallback>
                        </Avatar>
                        {!c.isGroup && c.other && onlineUsers.has(c.other.id) && (
                          <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-green-500 border-2 border-background" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{conversationLabel(c)}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {c.isGroup
                            ? `${c.participants?.length ?? 0} participants`
                            : c.lastMessage
                              ? c.lastMessage.type === "VIDEO"
                                ? "🎥 Vidéo"
                                : c.lastMessage.type === "IMAGE"
                                  ? "🖼️ Image"
                                  : c.lastMessage.type === "DOCUMENT"
                                    ? "📄 Document"
                                    : plainPreview(c.lastMessage.content)
                              : "Pas encore de message"}
                        </p>
                      </div>
                      {c.unreadCount > 0 && (
                        <Badge className="shrink-0 bg-primary text-primary-foreground">{c.unreadCount}</Badge>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>

            {filteredConversations.length > 0 && (
            <div className="flex flex-col min-h-[70vh]">
              {!selected ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                  <MessageSquare className="size-10" />
                  <p className="text-sm">Sélectionnez une conversation ou démarrez-en une nouvelle.</p>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 px-4 py-3 border-b border-border/60">
                    <div className="relative">
                      <Avatar className="size-9">
                        <AvatarFallback>{initials(conversationLabel(selected))}</AvatarFallback>
                      </Avatar>
                      {!selected.isGroup && selected.other && onlineUsers.has(selected.other.id) && (
                        <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-green-500 border-2 border-background" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold leading-none truncate">{conversationLabel(selected)}</p>
                      <p className="text-xs text-muted-foreground mt-1 truncate">
                        {selected.isGroup
                          ? `${selected.participants?.length ?? 0} participants`
                          : peerTyping
                            ? "en train d'écrire…"
                            : onlineUsers.has(selected.other?.id ?? "")
                              ? "en ligne"
                              : selected.other?.email}
                      </p>
                    </div>
                    <ConversationExportButton
                      conversationId={selected.id}
                      apiBase="/api/admin/messages"
                    />
                    {selected.isGroup && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() => setGroupInfoOpen(true)}
                      >
                        <Users className="size-4" /> Participants
                      </Button>
                    )}
                  </div>

                  <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto p-4 space-y-3" role="region" aria-label="Fil de discussion" tabIndex={0}>
                    {loadingOlder && (
                      <div className="flex justify-center py-2">
                        <Loader2 className="size-4 animate-spin text-muted-foreground" />
                      </div>
                    )}
                    {messages
                      .filter((m) => !hiddenForMe.has(m.id))
                      .map((m, i) => {
                        const showDay = i === 0 || formatDay(messages[i - 1].createdAt) !== formatDay(m.createdAt)
                        return (
                          <Fragment key={m.id}>
                            {showDay && (
                              <div className="text-center text-xs text-muted-foreground my-2">
                                {formatDay(m.createdAt)}
                              </div>
                            )}
                            {firstUnreadId === m.id && (
                              <div className="flex items-center gap-2 my-2 text-xs font-medium text-primary" role="separator" aria-label="Premiers messages non lus">
                                <span className="h-px flex-1 bg-primary/30" />
                                Nouveaux messages
                                <span className="h-px flex-1 bg-primary/30" />
                              </div>
                            )}
                            <ChatMessage
                              message={m}
                              myId={myId}
                              isMine={m.senderId === myId}
                              canModerate
                              onQuote={handleQuote}
                              onReact={handleReact}
                              onEdit={handleEdit}
                              onDelete={handleDelete}
                              onReport={handleReport}
                              onScrollTo={scrollToMessage}
                              onRetrySend={handleRetry}
                            />
                          </Fragment>
                        )
                      })}
                  </div>

                  <div ref={composerRef}>
                    <MessageComposer
                      key={selected?.id ?? "none"}
                      draftKey={selected?.id ? `admin-message-${selected.id}` : undefined}
                      uploadUrl="/api/admin/messages/attachment"
                      onSend={handleSend}
                      onTypingChange={handleTyping}
                      disabled={!selected}
                      quotedMessage={composerQuoted}
                      onClearQuote={() => {
                        setQuoted(null)
                        setComposerQuoted(null)
                      }}
                    />
                  </div>
                </>
              )}
            </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={pickerOpen} onOpenChange={(open) => (open ? setPickerOpen(true) : resetPicker())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouveau message</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={pickerMode === "direct" ? "default" : "outline"}
                onClick={() => setPickerMode("direct")}
              >
                Message direct
              </Button>
              <Button
                size="sm"
                variant={pickerMode === "group" ? "default" : "outline"}
                onClick={() => setPickerMode("group")}
              >
                <Users className="size-4" /> Groupe
              </Button>
            </div>

            {pickerMode === "group" && (
              <Input
                placeholder="Nom du groupe..."
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                maxLength={120}
                aria-label="Nom du groupe"
              />
            )}

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Rechercher un membre (nom, email)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            {pickerMode === "group" && groupMembers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {groupMembers.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-xs"
                  >
                    {m.name}
                    <button
                      onClick={() => setGroupMembers((prev) => prev.filter((x) => x.id !== m.id))}
                      aria-label={`Retirer ${m.name}`}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="max-h-56 overflow-y-auto space-y-1" role="region" aria-label="Résultats de recherche" tabIndex={0}>
              {searching && (
                <div className="flex justify-center py-4">
                  <Loader2 className="size-5 animate-spin text-primary" />
                </div>
              )}
              {!searching && members.length === 0 && search.trim() && (
                <p className="text-sm text-muted-foreground text-center py-4">Aucun membre trouvé.</p>
              )}
              {members.map((m) => {
                const inGroup = groupMembers.some((x) => x.id === m.id)
                return (
                  <button
                    key={m.id}
                    onClick={() =>
                      pickerMode === "group"
                        ? setGroupMembers((prev) =>
                            inGroup ? prev.filter((x) => x.id !== m.id) : [...prev, m],
                          )
                        : setSelectedMember(m)
                    }
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left ${
                      pickerMode === "group" && inGroup ? "bg-primary/10" : "hover:bg-muted/60"
                    }`}
                  >
                    <Avatar className="size-8">
                      <AvatarFallback>{initials(m.name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{m.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{m.email}</p>
                    </div>
                    {pickerMode === "group" && inGroup && (
                      <span className="ml-auto text-primary text-xs">sélectionné</span>
                    )}
                  </button>
                )
              })}
            </div>

            {pickerMode === "direct" && selectedMember && (
              <div className="pt-3 border-t border-border space-y-2">
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">À :</span>
                  <span className="font-medium">{selectedMember.name}</span>
                  <button
                    onClick={() => setSelectedMember(null)}
                    className="ml-auto text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <textarea
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  rows={3}
                  placeholder="Ton message..."
                  className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary/50"
                />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={resetPicker}>
                    Annuler
                  </Button>
                  <Button onClick={() => startConversation(selectedMember.id)} disabled={!newText.trim()}>
                    <Send className="size-4" /> Envoyer
                  </Button>
                </div>
              </div>
            )}

            {pickerMode === "group" && (
              <div className="pt-3 border-t border-border space-y-2">
                <textarea
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  rows={2}
                  placeholder="Premier message (optionnel)..."
                  className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary/50"
                />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={resetPicker}>
                    Annuler
                  </Button>
                  <Button
                    onClick={startGroup}
                    disabled={!groupTitle.trim() || groupMembers.length === 0}
                  >
                    <Users className="size-4" /> Créer le groupe
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={groupInfoOpen} onOpenChange={setGroupInfoOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedGroup ? conversationLabel(selectedGroup) : "Groupe"}</DialogTitle>
          </DialogHeader>
          {selectedGroup && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                {selectedGroup.participants.length} participants
                {iAmGroupOwner ? " · tu es le créateur du groupe" : ""}
              </p>

              <div className="max-h-48 overflow-y-auto space-y-1" role="region" aria-label="Participants du groupe" tabIndex={0}>
                {selectedGroup.participants.map((p) => (
                  <div key={p.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50">
                    <Avatar className="size-7">
                      <AvatarFallback>{initials(p.name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm truncate">
                        {p.name}
                        {p.id === myId && <span className="text-muted-foreground"> (toi)</span>}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">{p.email}</p>
                    </div>
                    {p.role === "OWNER" && (
                      <Badge variant="secondary" className="shrink-0 text-xs">
                        Créateur
                      </Badge>
                    )}
                    {iAmGroupOwner && p.id !== myId && (
                      <button
                        onClick={() => removeGroupParticipant(p.id)}
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Retirer ${p.name}`}
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {iAmGroupOwner && (
                <div className="pt-3 border-t border-border space-y-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                    <Input
                      placeholder="Ajouter un participant..."
                      value={addQuery}
                      onChange={(e) => setAddQuery(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                  {addResults.length > 0 && (
                    <div className="max-h-36 overflow-y-auto space-y-1" role="region" aria-label="Membres à ajouter" tabIndex={0}>
                      {addResults
                        .filter((m) => !selectedGroup.participants.some((p) => p.id === m.id))
                        .map((m) => (
                          <button
                            key={m.id}
                            onClick={() => addGroupParticipant(m.id)}
                            className="w-full flex items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted/60"
                          >
                            <Avatar className="size-6">
                              <AvatarFallback>{initials(m.name)}</AvatarFallback>
                            </Avatar>
                            <span className="text-sm truncate flex-1">{m.name}</span>
                            <Plus className="size-4 text-primary" />
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-between gap-2 pt-2">
                <Button variant="outline" onClick={() => removeGroupParticipant(myId)}>
                  Quitter le groupe
                </Button>
                <Button onClick={() => setGroupInfoOpen(false)}>Fermer</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={moderationOpen} onOpenChange={setModerationOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>File de modération</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 max-h-[60vh] overflow-y-auto" role="region" aria-label="File de modération" tabIndex={0}>
            {loadingReports && (
              <div className="flex justify-center py-6">
                <Loader2 className="size-5 animate-spin text-primary" />
              </div>
            )}
            {!loadingReports && reports.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-6">Aucun signalement en attente.</p>
            )}
            {reports.map((r) => (
              <div key={r.id} className="rounded-md border border-border p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{r.messageSenderName}</span>
                  <span className="text-muted-foreground">
                    signalé par {r.reporterName} ({r.reporterEmail})
                  </span>
                </div>
                <p className="text-xs text-muted-foreground italic truncate">{r.messageContent || "📎 Pièce jointe"}</p>
                <p className="text-xs">
                  <span className="text-destructive font-medium">Motif : </span>
                  {r.reason}
                </p>
                <div className="flex justify-end gap-2 pt-1">
                  <Button variant="outline" size="sm" onClick={() => resolveReport(r.id)}>
                    Marquer traité
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => moderateDelete(r)}>
                    Supprimer le message
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </Page>
  )
}
