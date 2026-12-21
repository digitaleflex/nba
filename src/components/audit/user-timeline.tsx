"use client"

import { createElement, useMemo } from "react"
import {
  ArrowDown,
  Clock,
  Globe,
  LogIn,
  LogOut,
  Monitor,
  ShieldAlert,
} from "lucide-react"
import type { AuditEvent } from "@nba/lib/audit/types"
import { getActionIcon, getActionLabel } from "@nba/lib/audit/labels"
import { renderDescription } from "@nba/lib/audit/renderers"
import {
  formatDuration,
  formatTime,
  groupIntoSessions,
  type TimelineEvent,
  type TimelineSession,
} from "@nba/lib/audit/user-timeline"

const SEVERITY_DOT: Record<string, string> = {
  error: "bg-destructive",
  warning: "bg-amber-500",
  info: "bg-primary",
}

function SessionHeader({ session, index }: { session: TimelineSession; index: number }) {
  const SessionIcon = session.hasFailedLogin ? ShieldAlert : session.hasLogin ? LogIn : LogOut
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-border/50 bg-muted/20 px-3 py-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <SessionIcon className="size-3.5 text-muted-foreground" />
        Session {index + 1}
      </span>
      <span className="font-mono text-xs text-muted-foreground">
        {formatTime(session.startedAt)} → {formatTime(session.endedAt)}
      </span>
      <span
        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ${
          session.endedByLogout
            ? "bg-success/10 text-success"
            : "bg-muted/60 text-muted-foreground"
        }`}
        title="Durée entre le premier et le dernier événement de la session"
      >
        <Clock className="size-3" />
        {formatDuration(session.durationMs)}
      </span>
      <span className="text-xs text-muted-foreground">
        {session.events.length} événement{session.events.length > 1 ? "s" : ""}
      </span>
      {session.endedByLogout && (
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <LogOut className="size-3" />
          déconnexion
        </span>
      )}
      <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {session.ipAddresses.length > 0 && (
          <span className="inline-flex items-center gap-1 font-mono">
            <Globe className="size-3" />
            {session.ipAddresses.join(", ")}
          </span>
        )}
        {session.browsers.length > 0 && (
          <span className="inline-flex items-center gap-1">
            <Monitor className="size-3" />
            {session.browsers.join(", ")}
          </span>
        )}
      </span>
    </div>
  )
}

function TimelineEntry({ event, isLast }: { event: TimelineEvent; isLast: boolean }) {
  const ActionIcon = getActionIcon(event.action)
  const dot = SEVERITY_DOT[event.severity] ?? SEVERITY_DOT.info

  const description = renderDescription({
    action: event.action,
    resourceType: event.resourceType,
    resourceLabel: event.resourceLabel,
    details: event.details,
    user: event.user,
  })

  return (
    <li className="grid grid-cols-[20px_1fr] gap-3">
      <div className="flex flex-col items-center" aria-hidden>
        <span className="relative flex size-5 items-center justify-center rounded-full border border-border/60 bg-background">
          <span className={`absolute size-1.5 rounded-full ${dot}`} />
        </span>
        {!isLast && (
          <span className="flex flex-1 flex-col items-center py-0.5">
            <span className="w-px flex-1 bg-border/60" />
            <ArrowDown className="size-3 text-border" />
          </span>
        )}
      </div>
      <div className="min-w-0 pb-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground">
            {createElement(ActionIcon, { className: "size-3" })}
            {getActionLabel(event.action)}
          </span>
          <span className="font-mono text-xs text-muted-foreground" title={new Date(event.createdAt).toLocaleString("fr-FR")}>
            {formatTime(event.createdAt)}
          </span>
          {event.isLoginFailed && (
            <span className="inline-flex items-center gap-1 rounded bg-destructive/10 px-1.5 py-0.5 text-xs font-medium text-destructive">
              <ShieldAlert className="size-3" />
              échec
            </span>
          )}
        </div>
        {description && <p className="mt-0.5 text-sm leading-relaxed text-foreground/80">{description}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {event.ipAddress && (
            <span className="inline-flex items-center gap-1 font-mono">
              <Globe className="size-3" />
              {event.ipAddress}
            </span>
          )}
          {event.userAgent && (
            <span className="inline-flex min-w-0 items-center gap-1" title={event.userAgent}>
              <Monitor className="size-3 shrink-0" />
              <span className="truncate">
                {[event.agent.browser, event.agent.os, event.agent.device].filter(Boolean).join(" · ")}
              </span>
            </span>
          )}
        </div>
      </div>
    </li>
  )
}

export interface UserTimelineProps {
  events: AuditEvent[]
  /** Seuil d'inactivité séparant deux sessions (30 min par défaut). */
  idleMs?: number
  className?: string
}

/**
 * « Vue Journée » : chronologie ascendante des événements d'un utilisateur,
 * regroupés par session (connexion → déconnexion ou inactivité) avec liaisons
 * visuelles, métadonnées navigateur/IP et durée de session calculée.
 */
export function UserTimeline({ events, idleMs, className }: UserTimelineProps) {
  const sessions = useMemo(() => groupIntoSessions(events, { idleMs }), [events, idleMs])

  if (sessions.length === 0) {
    return <p className="py-6 text-sm text-muted-foreground">Aucun événement pour cet utilisateur.</p>
  }

  return (
    <div className={className}>
      <ol aria-label="Chronologie des événements" className="space-y-4">
        {sessions.map((session, index) => (
          <li key={session.id} className="space-y-2">
            <SessionHeader session={session} index={index} />
            <ol className="pl-1">
              {session.events.map((event, eventIndex) => (
                <TimelineEntry
                  key={event.id}
                  event={event}
                  isLast={eventIndex === session.events.length - 1}
                />
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </div>
  )
}
