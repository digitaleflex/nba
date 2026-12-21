"use client"

import { MessageSquare } from "lucide-react"
import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@nba/design-system"
import { useMessagingUnread } from "@nba/lib/messaging-unread"

export function MessageBadge() {
  const { unreadTotal } = useMessagingUnread()
  const reduce = useReducedMotion()
  const label = `Messages${unreadTotal > 0 ? ` (${unreadTotal} non lus)` : ""}`

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger
          render={
            <Link
              href="/dashboard/messages"
              className="relative p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
              aria-label={label}
            >
              <MessageSquare className="size-4" aria-hidden="true" />
              {unreadTotal > 0 && (
                <motion.span
                  key={unreadTotal}
                  initial={{ scale: reduce ? 1 : 1.5 }}
                  animate={{ scale: 1 }}
                  transition={reduce ? { duration: 0.001 } : { type: "spring", stiffness: 300, damping: 12 }}
                  className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground leading-none"
                >
                  {unreadTotal > 9 ? "9+" : unreadTotal}
                </motion.span>
              )}
            </Link>
          }
        />
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
