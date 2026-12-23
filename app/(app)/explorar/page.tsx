'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Eye, Search, X } from 'lucide-react'
import { Avatar, UserName } from '@/components/eco/avatar'
import { PostThumb } from '@/components/eco/post-thumb'
import { useAuth } from '@/lib/auth-context'
import { useBlockedUsers } from '@/lib/blocks'
import { CATEGORIES, formatCount, totalViews } from '@/lib/constants'
import { useAllUsers, usePosts } from '@/lib/hooks'
import { cn } from '@/lib/utils'

export default function ExplorePage() {
  const { user } = useAuth()
  const { hidden } = useBlockedUsers(user?.uid)
  const { posts } = usePosts()
  const { users } = useAllUsers()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('q')
    if (initial) setQ(`#${initial}`)
  }, [])

  const term = q.trim().toLowerCase()
  const people = term && !term.startsWith('#')
    ? Object.values(users)
        .filter((u) => !hidden.has(u.uid) && (u.username?.includes(term) || u.name?.toLowerCase().includes(term)))
        .slice(0, 8)
    : []
  const grid = [...posts]
    .filter(
      (p) =>
        !hidden.has(p.uid) &&
        (!cat || p.category === cat || users[p.uid]?.category === cat) &&
        (!term || (p.caption ?? '').toLowerCase().includes(term.replace(/^#/, ''))),
    )
    .sort((a, b) => totalViews(b) - totalViews(a))

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 py-4 md:px-6 md:py-8">
      <header className="flex flex-col gap-0.5 px-4 md:px-0">
        <h1 className="font-display text-2xl font-bold leading-tight">Explorar</h1>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Descubra pessoas, categorias e as publicações em destaque na WorldChat.
        </p>
      </header>
      <div className="px-4 md:px-0">
        <div className="flex h-12 items-center gap-2.5 rounded-2xl border bg-card px-3.5 shadow-sm transition focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15">
          <Search className="size-4 shrink-0 text-primary" aria-hidden />
          <label className="sr-only" htmlFor="explore-q">Pesquisar</label>
          <input
            id="explore-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Pesquisar pessoas ou #hashtags"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Limpar pesquisa" className="rounded-full p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {people.length > 0 && (
        <ul className="flex flex-col px-4 md:px-0">
          {people.map((u) => (
            <li key={u.uid}>
              <Link href={`/u/${u.username}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-muted">
                <Avatar user={u} size={44} />
                <div className="min-w-0">
                  <UserName user={u} className="text-sm" />
                  <p className="truncate text-sm text-muted-foreground">{u.name}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 md:px-0">
        {['', ...CATEGORIES].map((c) => (
          <button
            key={c || 'all'}
            onClick={() => setCat(c)}
            className={cn('shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium', cat === c ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted')}
          >
            {c || 'Tudo'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 px-4 sm:grid-cols-3 md:px-0">
        {grid.map((p) => (
          <Link
            key={p.id}
            href={`/p/${p.id}`}
            className="group flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={p.caption ? `Abrir publicação: ${p.caption.slice(0, 60)}` : 'Abrir publicação'}
          >
            <div className="relative aspect-[4/5] overflow-hidden bg-muted">
              <PostThumb post={p} imgClassName="transition duration-500 group-hover:scale-[1.05]" />
              <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-foreground/50 to-transparent" />
              <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-bold text-foreground shadow-sm backdrop-blur">
                <Eye className="size-3" aria-hidden /> {formatCount(totalViews(p))}
              </span>
            </div>
            <div className="flex min-w-0 items-center gap-2 px-2.5 py-2">
              <Avatar user={users[p.uid]} size={22} />
              <UserName user={users[p.uid]} className="min-w-0 flex-1 text-[11.5px]" />
            </div>
          </Link>
        ))}
      </div>
      {grid.length === 0 && <p className="py-16 text-center text-sm text-muted-foreground">Nenhuma publicação encontrada.</p>}
    </div>
  )
}
