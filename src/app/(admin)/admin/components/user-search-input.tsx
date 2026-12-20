"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Loader2, Search, User } from "lucide-react"
import { cn } from "@nba/design-system"

export type SearchUser = {
  id: string
  name: string
  email: string
  isActive: boolean
  suspendedAt?: string | null
  role?: { name: string } | null
}

const DEBOUNCE_MS = 300

/**
 * Recherche d'utilisateur avec autocomplete débouncée (#229).
 * Combobox ARIA complet (flèches, Entrée, Échap), liste en overlays.
 */
export function UserSearchInput({ onSelect, placeholder = "Rechercher par email ou nom…" }: { onSelect: (user: SearchUser) => void; placeholder?: string }) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchUser[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const listId = useId()
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResults([])
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOpen(false)
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true)
    const handle = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/members/search?q=${encodeURIComponent(q)}`)
        if (res.ok) {
          const d = await res.json()
          setResults(d.users ?? [])
          setOpen(true)
          setActive(-1)
        }
      } finally {
        setLoading(false)
      }
    }, DEBOUNCE_MS)
    return () => clearTimeout(handle)
  }, [query])

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener("mousedown", onClick)
    return () => document.removeEventListener("mousedown", onClick)
  }, [open])

  function choose(user: SearchUser) {
    onSelect(user)
    setQuery("")
    setResults([])
    setOpen(false)
    setActive(-1)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open) return
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActive((a) => Math.min(results.length - 1, a + 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActive((a) => Math.max(0, a - 1))
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (active >= 0 && results[active]) choose(results[active])
    } else if (e.key === "Escape") {
      setOpen(false)
    }
  }

  return (
    <div className="relative" ref={boxRef}>
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          aria-label="Rechercher un compte"
          className="w-full pl-9 pr-9 py-2 text-sm rounded-lg border bg-background"
          placeholder={placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => { if (results.length > 0) setOpen(true) }}
        />
        {loading && <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 size-4 animate-spin text-muted-foreground" aria-hidden="true" />}
      </div>

      {open && (
        <ul id={listId} role="listbox" aria-label="Comptes trouvés" className="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto rounded-lg border bg-card p-1 shadow-lg">
          {results.length === 0 && !loading && (
            <li className="px-2.5 py-2 text-xs text-muted-foreground">Aucun compte trouvé.</li>
          )}
          {results.map((u, i) => (
            <li key={u.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(u)}
                onMouseEnter={() => setActive(i)}
                className={cn("w-full flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs cursor-pointer", i === active ? "bg-muted/60" : "hover:bg-muted/40")}
              >
                <User className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium truncate">{u.name}</span>
                  <span className="block text-muted-foreground truncate">{u.email}</span>
                </span>
                {u.role?.name && <span className="shrink-0 text-muted-foreground">{u.role.name}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
